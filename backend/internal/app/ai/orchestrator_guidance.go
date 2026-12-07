package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	aidomain "ots/backend/internal/domain/ai"
	guidancedomain "ots/backend/internal/domain/guidance"
	"ots/backend/internal/domain/identity"
	observationdomain "ots/backend/internal/domain/observation"
)

func (s *Service) orchestrateGuidanceMessage(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	input aidomain.SendMessageInput,
) (aidomain.SendMessageResult, error) {
	content := s.resolveContent(conversation.ID, principal.TenantID, input.Content, ctx)
	selectedID := strings.TrimSpace(input.SelectedCandidateID)

	if selectedID != "" {
		return s.handleGuidanceCandidateSelection(ctx, principal, conversation, selectedID, content)
	}
	if isAffirmative(content) {
		return s.handleAffirmation(ctx, principal, conversation)
	}
	if riskSummaryPattern.MatchString(content) {
		return s.assistantReply(conversation, s.buildRiskSignalSummary(ctx, principal.TenantID)), nil
	}
	if parentMeetingPrepPattern.MatchString(content) {
		return s.replyParentMeetingPrep(ctx, principal, conversation, content)
	}
	if openSupportPlansPattern.MatchString(content) {
		return s.replyOpenSupportPlans(ctx, principal, conversation, content)
	}
	if caseTimelineSummaryPattern.MatchString(content) {
		return s.replyCaseTimelineSummary(ctx, principal, conversation, content)
	}
	if observationSummaryPattern.MatchString(content) {
		query := extractStudentQueryBefore(content, observationSummaryPattern)
		if query == "" {
			return s.assistantReply(conversation, "Hangi öğrencinin gözlem özetini istediğinizi belirtir misiniz?"), nil
		}
		return s.replyObservationSummary(ctx, principal, conversation, query)
	}
	if supportPlanPattern.MatchString(content) {
		return s.startGuidanceStudentDraft(ctx, principal, conversation, content, aidomain.ActionCreateSupportPlan)
	}
	if guidanceNotePattern.MatchString(content) || observationIntentPattern.MatchString(content) {
		return s.startGuidanceStudentDraft(ctx, principal, conversation, content, aidomain.ActionCreateGuidanceNote)
	}

	return s.assistantReply(conversation, "Rehberlik panelinde öğrenci arama, rehberlik notu, destek planı, vaka özeti, açık plan listesi, veli görüşmesi hazırlığı, risk sinyali ve gözlem özeti isteklerini destekliyorum."), nil
}

func (s *Service) startGuidanceStudentDraft(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	content string,
	actionType aidomain.ActionType,
) (aidomain.SendMessageResult, error) {
	query := extractStudentQuery(content)
	if query == "" {
		if actionType == aidomain.ActionCreateSupportPlan {
			return s.assistantReply(conversation, "Hangi öğrenci için destek planı hazırlamamı istersiniz? Örneğin: \"Efe Demir adlı öğrenci için destek planı hazırla: Haftalık takip görüşmesi.\""), nil
		}
		return s.assistantReply(conversation, "Hangi öğrenci için rehberlik notu oluşturmamı istersiniz? Örneğin: \"Efe Demir adlı öğrenci için rehberlik notu oluştur: Görüşmede sınav kaygısını anlattı.\""), nil
	}
	candidates, err := s.searchGuidanceStudents(ctx, principal, query)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	return s.pickCandidatesOrReply(conversation, candidates, query, func(candidate aidomain.Candidate) (aidomain.SendMessageResult, error) {
		switch actionType {
		case aidomain.ActionCreateSupportPlan:
			return s.prepareGuidanceSupportPlanDraft(ctx, principal, conversation, candidate, content)
		default:
			return s.prepareGuidanceNoteDraft(ctx, principal, conversation, candidate, content)
		}
	})
}

func (s *Service) handleGuidanceCandidateSelection(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	studentID string,
	content string,
) (aidomain.SendMessageResult, error) {
	if s.guidance == nil || !s.guidance.CanAccessStudent(ctx, principal.TenantID, principal.UserID, studentID) {
		return aidomain.SendMessageResult{}, ErrForbidden
	}
	students, err := s.guidance.ListStudents(ctx, principal.TenantID, principal.UserID)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	var selected *guidancedomain.Student
	for i := range students {
		if students[i].ID == studentID {
			selected = &students[i]
			break
		}
	}
	if selected == nil {
		return aidomain.SendMessageResult{}, ErrForbidden
	}
	candidate := s.studentCandidateFromGuidance(*selected)
	source := s.resolveContent(conversation.ID, principal.TenantID, content, ctx)
	switch {
	case caseTimelineSummaryPattern.MatchString(source):
		return s.replyCaseTimelineForCandidate(ctx, principal, conversation, candidate)
	case supportPlanPattern.MatchString(source):
		return s.prepareGuidanceSupportPlanDraft(ctx, principal, conversation, candidate, source)
	default:
		return s.prepareGuidanceNoteDraft(ctx, principal, conversation, candidate, source)
	}
}

func (s *Service) prepareGuidanceNoteDraft(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	candidate aidomain.Candidate,
	rawContent string,
) (aidomain.SendMessageResult, error) {
	if s.guidance == nil || !s.guidance.CanAccessStudent(ctx, principal.TenantID, principal.UserID, candidate.ID) {
		return aidomain.SendMessageResult{}, ErrForbidden
	}
	className := strings.TrimSpace(strings.Split(candidate.Meta, " / No:")[0])
	body := sanitizeGuidanceBody(rawContent)
	title := extractTitle(rawContent, candidate.Label+" görüşme notu")
	payload := aidomain.CreateGuidanceNotePayload{
		StudentID:   candidate.ID,
		StudentName: candidate.Label,
		ClassName:   className,
		NoteType:    string(guidancedomain.NoteTypeMeeting),
		Title:       title,
		Body:        body,
	}
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	action, err := s.createPendingAction(ctx, principal, conversation.ID, aidomain.ActionCreateGuidanceNote, aidomain.RiskHigh, payloadBytes, fmt.Sprintf(
		"Öğrenci: %s - %s\nİşlem: Rehberlik notu oluşturma\nBaşlık: %s\nNot: %s",
		candidate.Label, className, title, body,
	))
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	return aidomain.SendMessageResult{
		Message: aidomain.Message{
			ConversationID: conversation.ID,
			Role:           "assistant",
			Content:        fmt.Sprintf("%s için rehberlik notu taslağını hazırladım. Onaylıyor musunuz?", candidate.Label),
		},
		PendingAction: summarizePendingAction(action),
	}, nil
}

func (s *Service) prepareGuidanceSupportPlanDraft(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	candidate aidomain.Candidate,
	rawContent string,
) (aidomain.SendMessageResult, error) {
	if s.guidance == nil || !s.guidance.CanAccessStudent(ctx, principal.TenantID, principal.UserID, candidate.ID) {
		return aidomain.SendMessageResult{}, ErrForbidden
	}
	className := strings.TrimSpace(strings.Split(candidate.Meta, " / No:")[0])
	title := extractTitle(rawContent, candidate.Label+" destek planı")
	description := sanitizeGuidanceBody(rawContent)
	payload := aidomain.CreateSupportPlanPayload{
		StudentID:   candidate.ID,
		StudentName: candidate.Label,
		ClassName:   className,
		Title:       title,
		Description: description,
		Status:      string(guidancedomain.PlanStatusOpen),
	}
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	action, err := s.createPendingAction(ctx, principal, conversation.ID, aidomain.ActionCreateSupportPlan, aidomain.RiskHigh, payloadBytes, fmt.Sprintf(
		"Öğrenci: %s - %s\nİşlem: Destek planı oluşturma\nBaşlık: %s\nAçıklama: %s",
		candidate.Label, className, title, description,
	))
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	return aidomain.SendMessageResult{
		Message: aidomain.Message{
			ConversationID: conversation.ID,
			Role:           "assistant",
			Content:        fmt.Sprintf("%s için destek planı taslağını hazırladım. Onaylıyor musunuz?", candidate.Label),
		},
		PendingAction: summarizePendingAction(action),
	}, nil
}

func (s *Service) searchGuidanceStudents(ctx context.Context, principal identity.Principal, query string) ([]aidomain.Candidate, error) {
	if s.guidance == nil {
		return nil, ErrForbidden
	}
	students, err := s.guidance.ListStudents(ctx, principal.TenantID, principal.UserID)
	if err != nil {
		return nil, err
	}
	normalizedQuery := normalizeName(query)
	out := make([]aidomain.Candidate, 0, 5)
	for _, student := range students {
		if !nameMatches(normalizedQuery, student.FullName) {
			continue
		}
		out = append(out, s.studentCandidateFromGuidance(student))
		if len(out) >= 5 {
			break
		}
	}
	return out, nil
}

func (s *Service) replyObservationSummary(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	query string,
) (aidomain.SendMessageResult, error) {
	candidates, err := s.searchGuidanceStudents(ctx, principal, query)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	if len(candidates) == 0 {
		return s.assistantReply(conversation, "Bu öğrenci için gözlem özeti bulamadım."), nil
	}
	if len(candidates) > 1 {
		return aidomain.SendMessageResult{
			Message: aidomain.Message{
				ConversationID: conversation.ID,
				Role:           "assistant",
				Content:        "Birden fazla öğrenci adayı buldum. Lütfen doğru öğrenciyi seçin.",
			},
			Candidates: candidates,
		}, nil
	}
	return s.assistantReply(conversation, s.buildStudentObservationSummary(ctx, principal.TenantID, candidates[0])), nil
}

func (s *Service) buildRiskSignalSummary(ctx context.Context, tenantID string) string {
	if s.observation == nil {
		return "Risk sinyalleri şu an alınamadı."
	}
	items := s.observation.List(ctx, tenantID)
	type signal struct {
		student string
		class   string
		category observationdomain.Category
		count   int
	}
	grouped := map[string]*signal{}
	for _, item := range items {
		if !isRiskCategory(item.Category) {
			continue
		}
		key := item.StudentID + ":" + string(item.Category)
		current, ok := grouped[key]
		if !ok {
			grouped[key] = &signal{student: item.StudentName, class: item.ClassName, category: item.Category, count: 1}
			continue
		}
		current.count++
	}
	if len(grouped) == 0 {
		return "Bugün için kayıtlı risk sinyali bulunmuyor."
	}
	lines := make([]string, 0, len(grouped))
	for _, item := range grouped {
		lines = append(lines, fmt.Sprintf("- %s (%s): %s sinyali, %d kayıt", item.student, item.class, categoryLabel(item.category), item.count))
	}
	sort.Strings(lines)
	return "Bugünkü risk sinyalleri:\n" + strings.Join(lines, "\n")
}

func (s *Service) buildStudentObservationSummary(ctx context.Context, tenantID string, candidate aidomain.Candidate) string {
	if s.observation == nil {
		return "Gözlem özeti alınamadı."
	}
	items := s.observation.List(ctx, tenantID)
	counts := map[observationdomain.Category]int{}
	total := 0
	for _, item := range items {
		if item.StudentID != candidate.ID {
			continue
		}
		counts[item.Category]++
		total++
	}
	if total == 0 {
		return candidate.Label + " için kayıtlı öğretmen gözlemi bulunmuyor."
	}
	parts := make([]string, 0, len(counts))
	for category, count := range counts {
		parts = append(parts, fmt.Sprintf("%s: %d", categoryLabel(category), count))
	}
	sort.Strings(parts)
	return fmt.Sprintf("%s için toplam %d gözlem kaydı var. Kategori dağılımı: %s.", candidate.Label, total, strings.Join(parts, ", "))
}

func (s *Service) replyCaseTimelineSummary(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	content string,
) (aidomain.SendMessageResult, error) {
	query := extractStudentQueryBefore(content, caseTimelineSummaryPattern)
	if query == "" {
		return s.assistantReply(conversation, "Hangi öğrencinin vaka özetini istediğinizi yazar mısınız? Örneğin: \"Efe Demir vaka özeti\"."), nil
	}
	candidates, err := s.searchGuidanceStudents(ctx, principal, query)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	if len(candidates) == 0 {
		return s.assistantReply(conversation, fmt.Sprintf("\"%s\" adına uygun yetkili öğrenci bulamadım. Lütfen adı kontrol edin.", query)), nil
	}
	if len(candidates) > 1 {
		return aidomain.SendMessageResult{
			Message: aidomain.Message{
				ConversationID: conversation.ID,
				Role:           "assistant",
				Content:        "Birden fazla öğrenci adayı buldum. Lütfen doğru öğrenciyi seçin.",
			},
			Candidates: candidates,
		}, nil
	}
	return s.replyCaseTimelineForCandidate(ctx, principal, conversation, candidates[0])
}

func (s *Service) replyCaseTimelineForCandidate(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	candidate aidomain.Candidate,
) (aidomain.SendMessageResult, error) {
	since := s.clock().AddDate(0, 0, -30)
	summary, err := s.guidance.BuildStudentCaseTimelineSummary(ctx, principal.TenantID, principal.UserID, string(principal.Role), candidate.ID, since)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	return s.assistantReply(conversation, summary+"\n\nBu özet bilgilendirme amaçlıdır; karar için vaka dosyasını doğrudan inceleyin."), nil
}

func (s *Service) replyOpenSupportPlans(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	content string,
) (aidomain.SendMessageResult, error) {
	query := extractStudentQueryBefore(content, openSupportPlansPattern)
	if query == "" {
		return s.assistantReply(conversation, "Hangi öğrencinin açık destek planlarını listelememi istersiniz?"), nil
	}
	candidates, err := s.searchGuidanceStudents(ctx, principal, query)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	if len(candidates) == 0 {
		return s.assistantReply(conversation, "Bu öğrenci için açık destek planı bulamadım."), nil
	}
	if len(candidates) > 1 {
		return aidomain.SendMessageResult{
			Message: aidomain.Message{
				ConversationID: conversation.ID,
				Role:           "assistant",
				Content:        "Birden fazla öğrenci adayı buldum. Lütfen doğru öğrenciyi seçin.",
			},
			Candidates: candidates,
		}, nil
	}
	plans := s.guidance.ListPlans(ctx, principal.TenantID, principal.UserID, candidates[0].ID)
	open := make([]guidancedomain.SupportPlan, 0)
	for _, plan := range plans {
		if plan.Status == guidancedomain.PlanStatusOpen || plan.Status == guidancedomain.PlanStatusMonitoring {
			open = append(open, plan)
		}
	}
	if len(open) == 0 {
		return s.assistantReply(conversation, candidates[0].Label+" için açık veya izlemede destek planı bulunmuyor."), nil
	}
	lines := make([]string, 0, len(open)+1)
	lines = append(lines, candidates[0].Label+" için açık takip planları:")
	for _, plan := range open {
		line := "- " + plan.Title
		if plan.DueDate != "" {
			line += " (son tarih: " + plan.DueDate + ")"
		}
		lines = append(lines, line)
	}
	return s.assistantReply(conversation, strings.Join(lines, "\n")), nil
}

func (s *Service) replyParentMeetingPrep(
	ctx context.Context,
	principal identity.Principal,
	conversation aidomain.Conversation,
	content string,
) (aidomain.SendMessageResult, error) {
	query := extractStudentQueryBefore(content, parentMeetingPrepPattern)
	if query == "" {
		return s.assistantReply(conversation, "Hangi öğrenci için veli görüşmesi hazırlık özeti istediğinizi belirtir misiniz?"), nil
	}
	candidates, err := s.searchGuidanceStudents(ctx, principal, query)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	if len(candidates) == 0 {
		return s.assistantReply(conversation, "Bu öğrenci için hazırlık özeti oluşturamadım."), nil
	}
	if len(candidates) > 1 {
		return aidomain.SendMessageResult{
			Message: aidomain.Message{
				ConversationID: conversation.ID,
				Role:           "assistant",
				Content:        "Birden fazla öğrenci adayı buldum. Lütfen doğru öğrenciyi seçin.",
			},
			Candidates: candidates,
		}, nil
	}
	since := s.clock().AddDate(0, 0, -30)
	summary, err := s.guidance.BuildStudentCaseTimelineSummary(ctx, principal.TenantID, principal.UserID, string(principal.Role), candidates[0].ID, since)
	if err != nil {
		return aidomain.SendMessageResult{}, err
	}
	plans := s.guidance.ListPlans(ctx, principal.TenantID, principal.UserID, candidates[0].ID)
	openCount := 0
	for _, plan := range plans {
		if plan.Status == guidancedomain.PlanStatusOpen || plan.Status == guidancedomain.PlanStatusMonitoring {
			openCount++
		}
	}
	prep := summary + "\n- Açık/izlemede destek planı: " + fmt.Sprintf("%d", openCount)
	prep += "\n\nVeli görüşmesi öncesi bu özeti kontrol edin. Görüşme notunu onaylı kayıt olarak vaka dosyasına eklemeyi unutmayın."
	return s.assistantReply(conversation, prep), nil
}

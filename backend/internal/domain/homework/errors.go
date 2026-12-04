package homework

import "errors"

// ErrSubmissionGraded: teslim notlandıktan sonra öğrenci ya da veli yeniden teslim edemez.
var ErrSubmissionGraded = errors.New("homework submission already graded")

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { applyTheme, resolveTheme } from "./lib/theme";
import { ToastProvider } from "./components/toast/ToastProvider";
import "./styles/app.css";
import "./styles/super-admin.css";
import "./styles/super-admin-app.css";
import "./styles/admin-shell.css";
import "./styles/theme-colors.css";
import "./styles/theme.css";

applyTheme(resolveTheme());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <App />
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);


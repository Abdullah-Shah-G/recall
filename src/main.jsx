import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { Toaster } from "react-hot-toast";
import "./index.css";
import App from "./App.jsx";
import { store } from "./store.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <App />
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 2600,
          style: {
            background: "var(--surface)",
            color: "var(--ink)",
            border: "1px solid var(--line)",
            borderRadius: "0.75rem",
            boxShadow: "var(--sheet-shadow)",
            fontSize: "0.875rem",
            padding: "0.65rem 0.9rem",
          },
          success: {
            iconTheme: {
              primary: "var(--accent)",
              secondary: "var(--surface)",
            },
          },
          error: {
            iconTheme: {
              primary: "var(--danger)",
              secondary: "var(--surface)",
            },
          },
        }}
      />
    </Provider>
  </StrictMode>,
);

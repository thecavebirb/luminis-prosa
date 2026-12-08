import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@luminis/ui-tokens/tokens.css";
import "@luminis/ui-tokens/motion.css";
import "./styles/board.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

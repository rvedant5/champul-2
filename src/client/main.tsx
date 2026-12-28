import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./screens/game.css";
import "./screens/gameCards.css";
import "./screens/gamePlayers.css";
import "./screens/gameDock.css";
import "./screens/gameMedia.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root element in index.html");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

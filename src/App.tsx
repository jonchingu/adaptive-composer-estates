import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { placeFromPath } from "@/lib/estate/paths";
import { AgentPage } from "@/pages/AgentPage";
import { ErrorBoundary } from "@/pages/ErrorBoundary";
import { EstatePage } from "@/pages/EstatePage";
import { EstatesPage } from "@/pages/EstatesPage";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { AgentNewPage } from "@/pages/AgentNewPage";

/** Path switch only. The Worker serves index.html for every non-API path. */
const ROUTES: Record<string, () => React.ReactNode> = {
  "/": HomePage,
  "/agent": AgentPage,
  "/estate": EstatePage,
  "/estates": EstatesPage,
  "/agent/new": AgentNewPage,
};

export function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const Page = placeFromPath(path) ? EstatePage : (ROUTES[path] ?? NotFoundPage);
  return (
    <TooltipProvider>
      <ErrorBoundary>
        <Page />
      </ErrorBoundary>
      <Toaster />
    </TooltipProvider>
  );
}

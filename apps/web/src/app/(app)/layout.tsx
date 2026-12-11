import { Suspense } from "react";
import { AskHost } from "@/components/shell/ask";
import { GlobalHotkeys } from "@/components/shell/hotkeys";
import { Sidebar, TabBar } from "@/components/shell/nav";
import { PushRefresh } from "@/components/shell/push-refresh";
import { ThemeSync } from "@/components/shell/theme";

// AI commands can take a while on high reasoning effort
export const maxDuration = 120;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Suspense fallback={<div className="hidden w-[84px] shrink-0 lg:block" />}>
        <Sidebar />
      </Suspense>
      <main className="pb-tabbar min-w-0 flex-1 px-4 pt-safe sm:px-6 lg:px-10">
        <div className="mx-auto w-full max-w-[640px] lg:max-w-[720px]">{children}</div>
      </main>
      <Suspense>
        <TabBar />
      </Suspense>
      <AskHost />
      <GlobalHotkeys />
      <ThemeSync />
      <PushRefresh />
    </div>
  );
}

import { BackToScreener } from "@/components/BackToScreener";
import { CopyGuard } from "@/components/CopyGuard";
import { ModelBook } from "@/components/ModelBook";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";
import { isDemo } from "@/lib/config";
import { readOwnProfile } from "@/lib/own-profile";

export const dynamic = "force-dynamic";
export const metadata = { title: "Model Book · LuxBoom" };

// Charts a member saved to study (supabase/model-book.sql). Signed-in members only: see lib/supabase/middleware.ts.
export default async function ModelBookPage() {
  const me = await readOwnProfile();
  return (
    <>
      <CopyGuard active={!isDemo && !me.isAdmin} />
      <TopBar isAdmin={me.isAdmin} viewer={{ id: me.id, name: me.name || null, email: me.email }} demo={isDemo} />
      <main className="wrap admin">
        <BackToScreener label="Back to screener" />
        <h1>Model Book</h1>
        <p className="admin-hint">Charts worth studying, with your notes. Only you can see yours. For study, not a recommendation.</p>
        <ModelBook demo={isDemo} isAdmin={me.isAdmin} />
        <SiteFooter />
      </main>
      <PagePhoneNav all={isDemo || me.isAdmin} />
    </>
  );
}

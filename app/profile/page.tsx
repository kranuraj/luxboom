import Link from "next/link";
import { BackToScreener } from "@/components/BackToScreener";
import { ChangePassword } from "@/components/ChangePassword";
import { ChartChoice } from "@/components/ChartChoice";
import { ProfileForm } from "@/components/ProfileForm";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { TopBar } from "@/components/TopBar";
import { updateProfile } from "@/app/welcome/actions";
import { isDemo } from "@/lib/config";
import { readOwnProfile } from "@/lib/own-profile";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your profile · LuxBoom" };

export default async function ProfilePage() {
  const me = await readOwnProfile();
  return (
    <>
      <TopBar isAdmin={me.isAdmin} viewer={{ id: me.id, name: me.name || null, email: me.email }} demo={isDemo} />
      <main className="wrap admin">
        <BackToScreener label="Back to screener" />
        <h1>Your profile</h1>
        <div className="profile-grid">
          <section className="profile-card" aria-labelledby="details-title">
            <h2 id="details-title">Details</h2>
            {me.canEdit ? (
              <ProfileForm
                action={updateProfile}
                name={me.name}
                tradingview={me.tradingview}
                email={me.email}
                submitLabel="Save profile"
                lockedTradingview={Boolean(me.username)}
              />
            ) : (
              <p className="admin-hint">Profile details aren&apos;t available yet.</p>
            )}
          </section>
          <section className="profile-card" aria-labelledby="appearance-title">
            <h2 id="appearance-title">Appearance</h2>
            <p className="admin-hint">Light or dark, for the whole site on this device. System follows your phone or computer.</p>
            <ThemeSwitch />
          </section>
          <section className="profile-card" aria-labelledby="charts-title">
            <h2 id="charts-title">Charts</h2>
            <p className="admin-hint">What a stock name opens, on this device. LuxChart is the default.</p>
            <ChartChoice />
          </section>
          <section className="profile-card" aria-labelledby="tour-title-p">
            <h2 id="tour-title-p">Tour</h2>
            <p className="admin-hint">A quick look around LuxBoom in 8 steps.</p>
            <Link href="/?tour=1" className="button">Take the tour</Link>
          </section>
          <section className="profile-card" aria-labelledby="password-title">
            <h2 id="password-title">Password</h2>
            <ChangePassword disabled={isDemo} showLinkHint={me.isAdmin} />
          </section>
        </div>
        <SiteFooter />
      </main>
      <PagePhoneNav all={isDemo || me.isAdmin} />
    </>
  );
}

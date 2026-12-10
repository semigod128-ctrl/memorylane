import { ArrowRight, Lock, Sparkles, CalendarHeart, Gift, Moon, Sun } from 'lucide-react';
import { EDITORIAL_PHOTOS } from '../lib/sampleMemories';
import type { ThemeMode } from '../lib/useTheme';
import { SafePhoto } from './SafePhoto';

interface LandingGateProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  error: string | null;
  pendingInviteCode: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function LandingGate({
  onSignIn,
  signingIn,
  error,
  pendingInviteCode,
  theme,
  onToggleTheme,
}: LandingGateProps) {
  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] text-[#111114] dark:text-[#F5F3EE] flex flex-col transition-colors duration-200">
      <header className="w-full max-w-[1280px] mx-auto px-6 md:px-10 py-6 flex items-center justify-between gap-8 border-b border-[#E7E2D8] dark:border-[#24242F]">
        <span className="font-serif text-xl font-semibold tracking-tight text-[#111114] dark:text-[#F5F3EE] whitespace-nowrap shrink-0">
          MEMORYLANE
        </span>
        <nav className="hidden md:flex items-center gap-8 text-sm text-[#57534E] dark:text-[#A9A4B3]">
          <a href="#on-this-day" className="hover:text-[#111114] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            On This Day
          </a>
          <a href="#secret-memories" className="hover:text-[#111114] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Secret Memories
          </a>
          <a href="#friendship-wrapped" className="hover:text-[#111114] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Friendship Wrapped
          </a>
          <a href="#private-dns" className="hover:text-[#111114] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Private DNS
          </a>
        </nav>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="p-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#2A2A36] bg-white dark:bg-[#16161C] text-[#57534E] dark:text-[#D5D0DF] hover:text-[#111114] dark:hover:text-white transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 md:px-10 py-14 md:py-20 space-y-20">
        {/* Split-Screen Editorial Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-8">
            <div className="space-y-6">
              <p className="text-xs font-mono tracking-wider text-[#6B5B8E] dark:text-[#C5B8E6]">
                Private Friend Scrapbook · Invite-Only Circles
              </p>
              <h1 className="font-serif text-4xl md:text-5xl lg:text-[3.5rem] leading-[1.08] tracking-tight text-[#111114] dark:text-[#F5F3EE]">
                A quiet digital home for the friendships worth keeping.
              </h1>
              <p className="text-base text-[#57534E] dark:text-[#A9A4B3] leading-relaxed max-w-md">
                Share candid photos and videos exclusively with your inner circle, revisit On This Day throwbacks, craft surprise birthday boxes, and celebrate your year together.
              </p>
            </div>

            <div className="space-y-4">
              {pendingInviteCode && (
                <p className="text-sm text-[#6B5B8E] dark:text-[#C5B8E6] font-medium">
                  You have an invite ticket ready: <span className="font-mono">{pendingInviteCode}</span>. Sign in to join your circle.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{signingIn ? 'Opening Google Sign-In...' : 'Enter Your Private Circle'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <p className="text-sm text-[#9F1239] dark:text-[#FDA4AF]" role="alert">
                  {error}
                </p>
              )}

              <p className="text-xs text-[#78716C] dark:text-[#8A8596]">
                Private by default · Protected media rules · Private DNS &amp; webhook ready
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-12 gap-4 min-h-[420px]">
            <div className="col-span-8 relative rounded-2xl overflow-hidden bg-[#ECE7DF] dark:bg-[#1B1B22]">
              <SafePhoto
                src={EDITORIAL_PHOTOS.coastalRoadtrip}
                alt="Four close friends laughing at golden hour by the coast"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6 text-white">
                <p className="text-xs font-mono text-white/80">On This Day · 2 Years Ago</p>
                <p className="font-serif text-xl mt-1">Golden Hour on Highway 1</p>
              </div>
            </div>
            <div className="col-span-4 flex flex-col gap-4">
              <div className="flex-1 rounded-2xl overflow-hidden bg-[#ECE7DF] dark:bg-[#1B1B22]">
                <SafePhoto
                  src={EDITORIAL_PHOTOS.kyotoWalk}
                  alt="Friends walking down a lantern-lit Kyoto alley after rain"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 rounded-2xl overflow-hidden bg-[#ECE7DF] dark:bg-[#1B1B22]">
                <SafePhoto
                  src={EDITORIAL_PHOTOS.rooftopDinner}
                  alt="Candlelit rooftop dinner with close friends under string lights"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width Editorial Feature Strip Below Hero */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-10 border-t border-[#E7E2D8] dark:border-[#24242F]">
          <div id="on-this-day" className="space-y-2.5">
            <CalendarHeart className="w-5 h-5 text-[#6B5B8E] dark:text-[#C5B8E6]" strokeWidth={1.6} />
            <h2 className="font-serif text-lg font-medium text-[#111114] dark:text-[#F5F3EE]">On This Day</h2>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed">
              Automatically resurfaces memories captured on today&apos;s date in past years so your group can reminisce together.
            </p>
          </div>
          <div id="secret-memories" className="space-y-2.5">
            <Gift className="w-5 h-5 text-[#6B5B8E] dark:text-[#C5B8E6]" strokeWidth={1.6} />
            <h2 className="font-serif text-lg font-medium text-[#111114] dark:text-[#F5F3EE]">Secret Memories</h2>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed">
              Collect surprise birthday photos and notes hidden from the guest of honor until the exact moment of reveal.
            </p>
          </div>
          <div id="friendship-wrapped" className="space-y-2.5">
            <Sparkles className="w-5 h-5 text-[#6B5B8E] dark:text-[#C5B8E6]" strokeWidth={1.6} />
            <h2 className="font-serif text-lg font-medium text-[#111114] dark:text-[#F5F3EE]">Friendship Wrapped</h2>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed">
              Cinematic yearly slideshows, AI-written stories you can freely edit, and your circle&apos;s funniest highlights.
            </p>
          </div>
          <div id="private-dns" className="space-y-2.5">
            <Lock className="w-5 h-5 text-[#6B5B8E] dark:text-[#C5B8E6]" strokeWidth={1.6} />
            <h2 className="font-serif text-lg font-medium text-[#111114] dark:text-[#F5F3EE]">Private DNS &amp; Integrations</h2>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed">
              Bind your circle to a private split-DNS domain, connect group webhooks, sync ICS calendars, and export backups.
            </p>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1280px] mx-auto px-6 md:px-10 py-6 border-t border-[#E7E2D8] dark:border-[#24242F] flex flex-wrap items-center justify-between gap-4 text-xs text-[#78716C] dark:text-[#8A8596]">
        <span>MEMORYLANE · Private Digital Scrapbook</span>
        <span>Another year, another thousand memories.</span>
      </footer>
    </div>
  );
}

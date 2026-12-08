import { OnboardingWizard } from '@/components/onboarding/wizard';

export const metadata = { title: 'Welcome' };

/** The questions sit on the empty wall of a cosy painted study corner, so the first screen feels like a calm place to start. */
export default function WelcomePage() {
  return (
    <div className="relative min-h-full w-full flex-1 self-stretch overflow-hidden rounded-3xl">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative painted background */}
      <img src="/art/scene/desk.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover object-left opacity-90" />
      <div className="relative mx-auto flex min-h-full w-full max-w-6xl items-center justify-center px-4 py-8 sm:py-12 lg:justify-end lg:pr-12">
        <div className="w-full max-w-xl rounded-3xl border bg-surface/95 p-5 shadow-xl backdrop-blur-sm sm:p-7">
          <OnboardingWizard />
        </div>
      </div>
    </div>
  );
}

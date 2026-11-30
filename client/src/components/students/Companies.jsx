import { assets } from "../../assets/assets";

const logos = [
  { src: assets.vercel_logo, alt: "Vercel", className: "w-20 md:w-24" },
  { src: assets.figma_logo, alt: "Figma", className: "w-24 md:w-28" },
  { src: assets.adobe_logo, alt: "Adobe", className: "w-20 md:w-24" },
];

function Companies() {
  return (
    <section className="border-b border-line bg-canvas px-4 py-12 sm:px-8 md:px-16 lg:px-20">
      <div
        className="reveal mx-auto flex max-w-[1500px] flex-col items-center gap-8 md:flex-row md:justify-between"
        data-reveal
      >
        <div className="flex items-center gap-3">
          <span className="h-px w-8 bg-accent" />
          <p className="mono text-xs uppercase tracking-[0.1em] text-slate-500">
            Learners from teams at
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-10 md:gap-16">
          {logos.map((logo) => (
            <img
              key={logo.alt}
              src={logo.src}
              alt={logo.alt}
              className={`${logo.className} grayscale opacity-55 transition-all duration-300 hover:grayscale-0 hover:opacity-100`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default Companies;

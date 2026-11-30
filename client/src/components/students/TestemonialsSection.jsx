import { Link } from "react-router-dom";
import { dummyTestimonial } from "../../assets/assets";
import RatingStars from "../common/RatingStars";
import { ArrowUpRight } from "../common/Icons";

function TestemonialsSection() {
  return (
    <section className="bg-canvas px-4 py-16 sm:px-8 md:px-16 lg:px-20">
      <div className="mx-auto max-w-[1500px]">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow">02 / Notes from the field</p>
            <h2 className="display mt-4 text-4xl font-semibold leading-tight text-ink md:text-5xl">
              What learners say after they ship.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-600 md:text-base">
            Short, honest stories from people who used Growgar to learn a skill
            and then put it to work.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3 md:gap-5">
          {(dummyTestimonial || []).slice(0, 3).map((testimonial, index) => (
            <article
              key={testimonial.name || index}
              className={`reveal relative flex h-full flex-col border border-ink/20 bg-card p-6 transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 ${
                index === 1 ? "md:translate-y-5" : ""
              }`}
              data-reveal
              style={{ "--reveal-delay": `${index * 90}ms` }}
            >
              <span className="absolute right-5 top-2 display text-6xl leading-none text-accent/20">
                “
              </span>
              <div className="flex items-center gap-3 border-b border-line pb-4">
                <img
                  src={testimonial.image}
                  alt={testimonial.name}
                  className="h-11 w-11 border border-ink/15 object-cover grayscale transition duration-300 hover:grayscale-0"
                />
                <div>
                  <h3 className="font-display text-lg font-semibold text-ink">
                    {testimonial.name}
                  </h3>
                  <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                    {testimonial.role}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <RatingStars
                  rating={testimonial.rating}
                  parentStyles="flex gap-0.5"
                  imgStyles="h-4 w-4"
                />
              </div>
              <p className="mt-5 flex-1 text-sm leading-relaxed text-slate-700 md:text-base">
                {testimonial.feedback}
              </p>
              <Link
                to="/course-list"
                className="link-underline mt-6 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
              >
                Explore courses <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default TestemonialsSection;

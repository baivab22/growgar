import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import SearchBar from "../../components/students/SearchBar";
import CourseCard from "../../components/students/CourseCard";
import { useCourses } from "../../context/CourseContext";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import Footer from "../../components/students/Footer";
import {
  ArrowUpRight,
  Book,
  ChevronDown,
  Close,
  Grid,
  Layers,
  Refresh,
  Sliders,
  Sparkles,
  Tag,
  Trend,
  User,
  Video,
} from "../../components/common/Icons";
import { CLASS_MODES, COURSE_MODES } from "../../utils/courseHelpers";
import { assets } from "../../assets/assets";

const PAGE_LIMIT = 12;

const sortOptions = [
  { id: "newest", label: "Newest" },
  { id: "popular", label: "Popular" },
  { id: "rating", label: "Top rated" },
  { id: "price-low", label: "Price: low" },
  { id: "price-high", label: "Price: high" },
  { id: "featured", label: "Featured" },
];

const priceOptions = [
  { id: "all", label: "Any price" },
  { id: "free", label: "Free" },
  { id: "paid", label: "Paid" },
];

const levelOptions = [
  { id: "all", label: "All levels" },
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

const quickSets = [
  {
    id: "free-start",
    label: "Free starter",
    icon: Book,
    patch: { price: "free", level: "beginner" },
  },
  { id: "live", label: "Live", icon: Video, patch: { classMode: "live" } },
  { id: "rated", label: "Top rated", icon: Trend, patch: { sort: "rating" } },
];

const selectClass =
  "w-full appearance-none rounded-xl border border-line bg-card/80 px-3.5 py-2.5 pr-9 text-sm font-medium text-ink outline-none transition-all focus:border-cobalt/70 focus-visible:ring-2 focus-visible:ring-cobalt/25";

function GroupHeading({ number, children }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lime font-mono text-[10px] font-bold text-cobalt">
        {number}
      </span>
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
        {children}
      </span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function FieldLabel({ icon: Icon, children }) {
  return (
    <span className="mb-2 flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">
      {Icon && <Icon className="h-3.5 w-3.5 text-cobalt" />}
      {children}
    </span>
  );
}

function SelectField({ label, icon, value, onChange, children }) {
  return (
    <label className="group block">
      <FieldLabel icon={icon}>{label}</FieldLabel>
      <span className="relative block">
        <select
          aria-label={label}
          value={value}
          onChange={onChange}
          className={selectClass}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 transition-transform group-focus-within:rotate-180 group-focus-within:text-cobalt" />
      </span>
    </label>
  );
}

function SegmentGroup({ label, icon, options, value, onChange, columns = 2 }) {
  const columnClass = columns === 3 ? "grid-cols-3" : "grid-cols-2";

  return (
    <div>
      <FieldLabel icon={icon}>{label}</FieldLabel>
      <div
        role="group"
        aria-label={label}
        className={`grid gap-1.5 rounded-2xl border border-line bg-paper/60 p-1.5 ${columnClass}`}
      >
        {options.map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={`min-h-[36px] rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 ${
                active
                  ? "bg-cobalt text-white shadow-hard-sm"
                  : "text-slate-600 hover:bg-card hover:text-cobalt"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const decodeQuery = (value) => {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const titleCase = (value) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : "";

function CoursesList() {
  const navigate = useNavigate();
  const { query } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const {
    courseFacets,
    fetchCourses,
    listingCourses,
    listingPagination,
    listingLoading,
    listingError,
  } = useCourses();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Legacy /course-list/:query links seed the server-driven `search` param.
  useEffect(() => {
    const decoded = decodeQuery(query);
    if (!decoded || searchParams.get("search") === decoded) return;
    const next = new URLSearchParams(searchParams);
    next.set("search", decoded);
    next.delete("page");
    setSearchParams(next, { replace: true });
  }, [query, searchParams, setSearchParams]);

  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const instructor = searchParams.get("instructor") || "";
  const price = ["free", "paid"].includes(searchParams.get("price"))
    ? searchParams.get("price")
    : "";
  const level = levelOptions.some((item) => item.id === searchParams.get("level"))
    ? searchParams.get("level")
    : "all";
  const tag = searchParams.get("tag") || "";
  const classMode = CLASS_MODES.some((item) => item.id === searchParams.get("classMode"))
    ? searchParams.get("classMode")
    : "all";
  const courseMode = COURSE_MODES.some(
    (item) => item.id === searchParams.get("courseMode")
  )
    ? searchParams.get("courseMode")
    : "all";
  const sort = sortOptions.some((item) => item.id === searchParams.get("sort"))
    ? searchParams.get("sort")
    : "newest";
  const parsedPage = Number.parseInt(searchParams.get("page"), 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  // Facets come from the whole catalog, so learners can filter by every
  // instructor/mentor rather than only those on the first results page.
  const categories = useMemo(
    () => (Array.isArray(courseFacets?.categories) ? courseFacets.categories : []),
    [courseFacets]
  );
  const instructors = useMemo(
    () => (Array.isArray(courseFacets?.instructors) ? courseFacets.instructors : []),
    [courseFacets]
  );
  const tags = useMemo(
    () => (Array.isArray(courseFacets?.tags) ? courseFacets.tags : []),
    [courseFacets]
  );

  const categoryOptions = useMemo(
    () =>
      category && !categories.includes(category)
        ? [category, ...categories]
        : categories,
    [category, categories]
  );
  const instructorOptions = useMemo(
    () =>
      instructor && !instructors.some((item) => item.id === instructor)
        ? [{ id: instructor, name: "Selected instructor" }, ...instructors]
        : instructors,
    [instructor, instructors]
  );
  const tagOptions = useMemo(
    () => (tag && !tags.includes(tag) ? [tag, ...tags] : tags),
    [tag, tags]
  );

  const apiParams = useMemo(() => {
    const params = { page, limit: PAGE_LIMIT, sort };
    if (search.trim()) params.search = search.trim();
    if (category) params.category = category;
    if (instructor) params.instructor = instructor;
    if (price) params.price = price;
    // The API uses `level` for concrete levels; "all" means no constraint.
    if (level !== "all") params.level = level;
    if (tag) params.tag = tag;
    if (classMode !== "all") params.classMode = classMode;
    if (courseMode !== "all") params.courseMode = courseMode;
    return params;
  }, [
    page,
    sort,
    search,
    category,
    instructor,
    price,
    level,
    tag,
    classMode,
    courseMode,
  ]);

  useEffect(() => {
    fetchCourses(apiParams);
  }, [fetchCourses, apiParams]);

  const totalPages = Math.max(0, Number(listingPagination?.pages) || 0);
  const totalResults = Number(listingPagination?.total) || 0;
  const courses = Array.isArray(listingCourses) ? listingCourses : [];

  const updateParam = useCallback(
    (key, value) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!value || value === "all" || value === "newest") next.delete(key);
          else next.set(key, value);
          next.delete("page");
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const goToPage = useCallback(
    (nextPage) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        return next;
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (!listingLoading && totalPages > 0 && page > totalPages) {
      goToPage(totalPages);
    }
  }, [listingLoading, totalPages, page, goToPage]);

  const clearParam = (key) => {
    if (key === "search") {
      const next = new URLSearchParams(searchParams);
      next.delete("search");
      next.delete("page");
      navigate(
        {
          pathname: "/course-list",
          search: next.toString() ? `?${next.toString()}` : "",
        },
        { replace: true }
      );
      return;
    }
    updateParam(key, "");
  };

  const clearAll = () => navigate("/course-list", { replace: true });
  const retry = () => fetchCourses(apiParams);

  const isQuickSetActive = (patch) =>
    Object.entries(patch).every(([key, value]) => searchParams.get(key) === value);

  const toggleQuickSet = useCallback(
    (patch) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          const alreadyActive = Object.entries(patch).every(
            ([key, value]) => next.get(key) === value
          );
          Object.entries(patch).forEach(([key, value]) => {
            if (alreadyActive) next.delete(key);
            else next.set(key, value);
          });
          next.delete("page");
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const activeFilters = useMemo(() => {
    const chips = [];
    if (search.trim()) chips.push({ key: "search", label: `“${search.trim()}”` });
    if (category) chips.push({ key: "category", label: `Category: ${category}` });
    if (instructor) {
      const name = instructorOptions.find((item) => item.id === instructor)?.name;
      chips.push({ key: "instructor", label: `Instructor: ${name || instructor}` });
    }
    if (price) chips.push({ key: "price", label: price === "free" ? "Free" : "Paid" });
    if (level !== "all") chips.push({ key: "level", label: `${titleCase(level)} level` });
    if (classMode !== "all") {
      const label = CLASS_MODES.find((item) => item.id === classMode)?.label || classMode;
      chips.push({ key: "classMode", label });
    }
    if (courseMode !== "all") {
      const label = COURSE_MODES.find((item) => item.id === courseMode)?.label || courseMode;
      chips.push({ key: "courseMode", label });
    }
    if (tag) chips.push({ key: "tag", label: `Tag: ${tag}` });

    if (sort !== "newest") {
      const label = sortOptions.find((item) => item.id === sort)?.label || sort;
      chips.push({ key: "sort", label: `Sort: ${label}` });
    }
    return chips;
  }, [
    search,
    category,
    instructor,
    instructorOptions,
    price,
    level,
    classMode,
    courseMode,
    tag,
    sort,
  ]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 1) return [];
    const size = Math.min(5, totalPages);
    const start = Math.max(1, Math.min(page - 2, totalPages - size + 1));
    return Array.from({ length: size }, (_, index) => start + index);
  }, [page, totalPages]);

  return (
    <>
      <div className="paper-grid min-h-[70vh] border-b border-line px-4 pb-16 pt-12 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-[1500px]">
          <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">Library / Index</p>
              <h1 className="display mt-4 text-4xl font-semibold leading-tight text-ink md:text-6xl">
                Find something worth learning.
              </h1>
              <p className="mono mt-5 inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-slate-500">
                <Link to="/" className="hover:text-cobalt">
                  Home
                </Link>
                <span className="text-cobalt">/</span>
                <span>Course list</span>
              </p>
            </div>
            <div className="w-full max-w-xl">
              <p className="mono mb-2 text-xs uppercase tracking-[0.1em] text-slate-500">
                Search the library
              </p>
              <SearchBar data={search} />
            </div>
          </div>

          <div className="mt-10 grid items-start gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
            <aside
              id="categories"
              aria-label="Course filters"
              className="scroll-mt-24 lg:sticky lg:top-24"
            >
              <section className="filter-deck relative overflow-hidden rounded-card border border-line bg-card shadow-hard">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full bg-cobalt/10 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-16 -left-12 h-32 w-32 rounded-full bg-lime/20 blur-2xl"
                />

                <div className="relative flex items-center justify-between gap-3 border-b border-line px-4 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-cobalt text-white shadow-accent">
                      <Sliders className="h-4 w-4" />
                      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-accent" />
                    </span>
                    <div className="min-w-0">
                      <p className="display truncate text-sm font-semibold text-ink">
                        Filter deck
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            activeFilters.length ? "bg-accent" : "bg-cobalt"
                          }`}
                        />
                        {activeFilters.length
                          ? `${activeFilters.length} active`
                          : "Refine results"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((open) => !open)}
                    aria-expanded={filtersOpen}
                    aria-controls="course-filter-fields"
                    className="ui-btn ui-btn-ghost h-10 rounded-full px-3 py-0 text-xs lg:hidden"
                  >
                    {filtersOpen ? "Done" : "Filters"}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        filtersOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                <div
                  id="course-filter-fields"
                  className={`${
                    filtersOpen ? "block" : "hidden"
                  } relative p-4 lg:block`}
                >
                  <div className="rounded-2xl border border-dashed border-cobalt/35 bg-paper/60 p-3">
                    <FieldLabel icon={Sparkles}>Quick starts</FieldLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {quickSets.map((item) => {
                        const QuickIcon = item.icon;
                        const active = isQuickSetActive(item.patch);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleQuickSet(item.patch)}
                            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 ${
                              active
                                ? "border-cobalt bg-cobalt/10 text-cobalt"
                                : "border-line bg-card text-slate-600 hover:border-cobalt/50 hover:text-cobalt"
                            }`}
                          >
                            <QuickIcon className="h-3 w-3" />
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-5 space-y-6">
                    <div>
                      <GroupHeading number="01">Discover</GroupHeading>
                      <div className="space-y-4">
                        <SelectField
                          label="Category"
                          icon={Book}
                          value={category}
                          onChange={(event) => updateParam("category", event.target.value)}
                        >
                          <option value="">All categories</option>
                          {categoryOptions.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </SelectField>

                        <SelectField
                          label="Instructor"
                          icon={User}
                          value={instructor}
                          onChange={(event) => updateParam("instructor", event.target.value)}
                        >
                          <option value="">All instructors</option>
                          {instructorOptions.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </SelectField>
                      </div>
                    </div>

                    <div>
                      <GroupHeading number="02">Shape</GroupHeading>
                      <div className="space-y-4">
                        <SegmentGroup
                          label="Difficulty"
                          icon={Layers}
                          options={levelOptions}
                          value={level}
                          onChange={(value) => updateParam("level", value)}
                        />

                        <SegmentGroup
                          label="Price"
                          icon={Tag}
                          options={priceOptions}
                          value={price || "all"}
                          onChange={(value) => updateParam("price", value)}
                          columns={3}
                        />

                        <SegmentGroup
                          label="Delivery"
                          icon={Grid}
                          options={COURSE_MODES}
                          value={courseMode}
                          onChange={(value) => updateParam("courseMode", value)}
                          columns={3}
                        />

                        <SegmentGroup
                          label="Format"
                          icon={Video}
                          options={CLASS_MODES}
                          value={classMode}
                          onChange={(value) => updateParam("classMode", value)}
                          columns={3}
                        />

                        <SelectField
                          label="Tag"
                          icon={Tag}
                          value={tag}
                          onChange={(event) => updateParam("tag", event.target.value)}
                        >
                          <option value="">Any tag</option>
                          {tagOptions.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </SelectField>
                      </div>
                    </div>

                    <div>
                      <GroupHeading number="03">Arrange</GroupHeading>
                      <SelectField
                        label="Sort by"
                        icon={Trend}
                        value={sort}
                        onChange={(event) => updateParam("sort", event.target.value)}
                      >
                        {sortOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={clearAll}
                    disabled={activeFilters.length === 0}
                    className="ui-btn ui-btn-soft mt-5 w-full justify-center text-xs"
                  >
                    <Refresh className="h-3.5 w-3.5" />
                    Reset everything
                  </button>
                </div>
              </section>
            </aside>

            <div className="min-w-0">

          {activeFilters.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
              <span className="mono mr-1 text-xs uppercase tracking-[0.08em] text-slate-500">
                Active
              </span>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={() => clearParam(filter.key)}
                  className="flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1.5 font-mono text-xs uppercase tracking-[0.05em] text-slate-600 transition-colors hover:border-cobalt/50 hover:text-cobalt"
                  aria-label={`Clear ${filter.label} filter`}
                >
                  {filter.label}
                  <Close className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-cobalt"
              >
                Clear all
              </button>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-line py-4">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
              {listingLoading
                ? "Searching the catalog…"
                : `${totalResults} course${totalResults === 1 ? "" : "s"} found`}
            </p>
            <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
              {activeFilters.length
                ? `${activeFilters.length} filter${activeFilters.length === 1 ? "" : "s"} applied`
                : "Showing all courses"}
            </p>
          </div>

          {listingError && !listingLoading && (
            <div className="mt-8 max-w-xl">
              <ErrorState
                title="Courses are temporarily unavailable"
                message={listingError}
                onRetry={retry}
              />
            </div>
          )}

          {listingLoading ? (
            <Loading label="Finding courses..." compact />
          ) : courses.length > 0 && !listingError ? (
            <div
              data-stagger
              className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {courses.map((course, index) => (
                <CourseCard key={course?._id || `course-${index}`} course={course} index={index} />
              ))}
            </div>
          ) : (
            !listingError && (
              <div className="mx-auto mt-10 max-w-xl rounded-card border border-dashed border-cobalt/30 bg-canvas">
                <EmptySection
                  imageSrc={assets.cat_pana}
                  title="No courses found"
                  description={
                    activeFilters.length
                      ? "Nothing matched these filters. Try a broader search."
                      : "New courses are on the way. Check back soon!"
                  }
                  actionLabel={activeFilters.length ? "Clear all filters" : "Browse all courses"}
                  onAction={clearAll}
                />
              </div>
            )
          )}

          {!listingLoading && !listingError && totalPages > 1 && (
            <nav
              aria-label="Course pages"
              className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5"
            >
              <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                Page {page} of {totalPages}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => goToPage(page - 1)}
                  disabled={page <= 1}
                  className="ui-btn ui-btn-ghost px-3 py-2 text-xs disabled:opacity-40"
                >
                  Previous
                </button>
                {pageNumbers.map((pageNumber) => {
                  const active = pageNumber === page;
                  return (
                    <button
                      key={pageNumber}
                      type="button"
                      onClick={() => goToPage(pageNumber)}
                      aria-current={active ? "page" : undefined}
                      aria-label={`Go to page ${pageNumber}`}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border font-mono text-xs transition-colors ${
                        active
                          ? "border-cobalt bg-cobalt text-white shadow-hard-sm"
                          : "border-line bg-card text-slate-600 hover:border-cobalt/50 hover:text-cobalt"
                      }`}
                    >
                      {pageNumber}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => goToPage(page + 1)}
                  disabled={page >= totalPages}
                  className="ui-btn ui-btn-ghost px-3 py-2 text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </nav>
          )}

          {!listingLoading && !listingError && courses.length > 0 && (
            <div className="mt-12 flex items-center justify-between border-t border-line pt-5">
              <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                Showing page {page} of {totalPages || 1}
              </p>
              <Link
                to="/"
                className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-ink hover:text-cobalt"
              >
                Back to home <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default CoursesList;

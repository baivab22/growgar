import "dotenv/config";
import mongoose from "mongoose";
import Course from "../models/Course.js";
import User from "../models/User.js";

if (!process.env.MONGODB_URI) {
  console.error("Set MONGODB_URI in server/.env first.");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, {
  dbName: "lms",
  serverSelectionTimeoutMS: 15000,
});

const educators = {
  baivab: "user_0052052026c1f52e287a40a5",
  baivabAlt: "user_ebfb625a0f1d1a89b82502ce",
  testing: "user_262ff9e4a9b19c4f53d4af24",
  educator: "user_66d7631969b00e8d54abbdb1",
};

const educatorIds = [...new Set(Object.values(educators))];
const foundEducators = await User.find(
  { _id: { $in: educatorIds } },
  "_id"
).lean();
const foundIds = new Set(foundEducators.map((user) => String(user._id)));
const missingEducators = educatorIds.filter((id) => !foundIds.has(id));

if (missingEducators.length) {
  console.error(`Missing educator users: ${missingEducators.join(", ")}`);
  await mongoose.disconnect();
  process.exit(1);
}

const youtubeUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
const youtubeThumb = (id) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;

const makeQuiz = (slug, lessonTitle, lessonNumber) => {
  const correct = `${lessonTitle}: the key idea, demonstrated step by step.`;
  const explanation = `Rewatch the section on "${lessonTitle}" and try the steps yourself before moving on.`;

  return [
    {
      questionId: `${slug}-q${lessonNumber}`,
      question: `What should you take away from “${lessonTitle}”?`,
      type: "single",
      options: [
        correct,
        "It is only useful for advanced engineers, so skip it for now.",
        "Nothing — the video is just background entertainment.",
      ],
      correctIndex: 0,
      points: 1,
      explanation,
      optionExplanations: [
        `Correct. ${explanation}`,
        `Not quite. ${lessonTitle} is designed to be useful at any level.`,
        `Not quite. ${explanation}`,
      ],
    },
  ];
};

const courses = [
  {
    slug: "web-development-fundamentals",
    title: "Web Development Fundamentals",
    subtitle: "Build your first real pages with HTML and modern CSS.",
    description:
      "Start from zero and learn how the web works. You will create semantic HTML, style it with modern CSS, and publish a small project you can show.",
    category: "Web Development",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.baivab,
    objectives: [
      "Write semantic HTML that is easy to maintain",
      "Style layouts with flexbox and CSS grid",
      "Publish a simple responsive web page",
    ],
    requirements: ["A computer", "A browser", "Curiosity"],
    tags: ["html", "css", "frontend", "web", "youtube"],
    lessons: [
      {
        title: "HTML: build the structure",
        video: "pQN-pnXPaVg",
        duration: 60,
      },
      {
        title: "CSS: style the page",
        video: "1Rs2ND1ryYc",
        duration: 55,
      },
    ],
  },
  {
    slug: "javascript-essentials",
    title: "JavaScript Essentials",
    subtitle: "Master variables, functions, arrays and the DOM.",
    description:
      "A practical introduction to JavaScript. Learn the language fundamentals, work with the DOM, and write small programs that solve real problems.",
    category: "Programming",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.baivab,
    objectives: [
      "Use variables, functions and conditionals confidently",
      "Manipulate arrays and objects",
      "Add interactivity to a web page with the DOM",
    ],
    requirements: ["Basic HTML knowledge", "A code editor"],
    tags: ["javascript", "programming", "frontend", "youtube"],
    lessons: [
      {
        title: "JavaScript fundamentals",
        video: "W6NZfCO5SIk",
        duration: 48,
      },
      {
        title: "JavaScript in the browser",
        video: "PkZNo7MFNFg",
        duration: 52,
      },
    ],
  },
  {
    slug: "python-programming",
    title: "Python Programming",
    subtitle: "From your first script to useful automation.",
    description:
      "Learn Python with clear, project-focused lessons. Understand core syntax, data structures, functions and how to automate everyday tasks.",
    category: "Programming",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.baivabAlt,
    objectives: [
      "Write clean Python scripts",
      "Work with lists, dictionaries and loops",
      "Automate a simple repeatable task",
    ],
    requirements: ["No prior programming experience needed"],
    tags: ["python", "programming", "automation", "youtube"],
    lessons: [
      {
        title: "Python basics",
        video: "_uQrJ0TkZlc",
        duration: 50,
      },
      {
        title: "Python project practice",
        video: "rfscVS0vtbw",
        duration: 58,
      },
    ],
  },
  {
    slug: "react-frontend-development",
    title: "React Frontend Development",
    subtitle: "Build component-driven interfaces with React.",
    description:
      "Learn modern React by building real interfaces. You will understand components, props, state, effects and how to structure a frontend app.",
    category: "Web Development",
    level: "intermediate",
    price: 499,
    discount: 10,
    educator: educators.baivabAlt,
    objectives: [
      "Compose UIs from reusable components",
      "Manage state and side effects",
      "Build a small interactive React application",
    ],
    requirements: ["JavaScript fundamentals", "Basic HTML and CSS"],
    tags: ["react", "frontend", "javascript", "ui", "youtube"],
    lessons: [
      {
        title: "React for beginners",
        video: "w7ejDZ8SWv8",
        duration: 62,
      },
      {
        title: "React crash course",
        video: "bMknfKXIFA8",
        duration: 45,
      },
    ],
  },
  {
    slug: "nodejs-backend-development",
    title: "Node.js Backend Development",
    subtitle: "Create APIs and server-side apps with Node.js.",
    description:
      "Move beyond the browser and learn how backend services work. Build a REST API, understand modules and handle requests with Node.js.",
    category: "Web Development",
    level: "intermediate",
    price: 699,
    discount: 15,
    educator: educators.testing,
    objectives: [
      "Understand the Node.js runtime",
      "Build a REST API with Express",
      "Handle routes, middleware and errors",
    ],
    requirements: ["JavaScript fundamentals", "Basic command line use"],
    tags: ["node", "backend", "api", "javascript", "youtube"],
    lessons: [
      {
        title: "Node.js essentials",
        video: "f2EqECiTBL8",
        duration: 54,
      },
    ],
  },
  {
    slug: "sql-and-database-design",
    title: "SQL and Database Design",
    subtitle: "Model data and query it with confidence.",
    description:
      "Learn relational databases from the ground up. Design clean tables, write useful SQL queries, and understand joins and constraints.",
    category: "Data & Databases",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.testing,
    objectives: [
      "Design normalized relational tables",
      "Write SELECT, JOIN and aggregate queries",
      "Apply keys and constraints correctly",
    ],
    requirements: ["No database experience required"],
    tags: ["sql", "database", "data", "backend", "youtube"],
    lessons: [
      {
        title: "SQL full course",
        video: "HXV3zeQKqGY",
        duration: 65,
      },
    ],
  },
  {
    slug: "git-and-github-workflow",
    title: "Git and GitHub Workflow",
    subtitle: "Version control, branches and collaboration.",
    description:
      "Stop fearing Git. Learn the commands and mental model you need to track changes, work with branches and collaborate through GitHub.",
    category: "DevOps",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.educator,
    objectives: [
      "Track changes with commits",
      "Work safely with branches and merges",
      "Collaborate using pull requests",
    ],
    requirements: ["A GitHub account", "A terminal"],
    tags: ["git", "github", "devops", "collaboration", "youtube"],
    lessons: [
      {
        title: "Git and GitHub for beginners",
        video: "8JJ101D3knE",
        duration: 42,
      },
    ],
  },
  {
    slug: "docker-and-containerization",
    title: "Docker and Containerization",
    subtitle: "Package, run and ship applications anywhere.",
    description:
      "Understand containers by using them. Build images, run containers, manage volumes and compose a small multi-service application.",
    category: "DevOps",
    level: "intermediate",
    price: 899,
    discount: 20,
    educator: educators.educator,
    objectives: [
      "Explain what containers are and why they matter",
      "Build and run Docker images",
      "Use Docker Compose for local development",
    ],
    requirements: ["Basic command line skills", "Docker Desktop installed"],
    tags: ["docker", "devops", "containers", "cloud", "youtube"],
    lessons: [
      {
        title: "Docker course for beginners",
        video: "3c-iBn73dDE",
        duration: 70,
      },
      {
        title: "Docker crash course",
        video: "fqMOX6JJhGo",
        duration: 46,
      },
    ],
  },
  {
    slug: "java-programming-foundations",
    title: "Java Programming Foundations",
    subtitle: "Core Java syntax, objects and problem solving.",
    description:
      "Build a solid Java foundation. Learn variables, control flow, classes and objects, then apply them to small coding exercises.",
    category: "Programming",
    level: "beginner",
    price: 399,
    discount: 0,
    educator: educators.baivab,
    objectives: [
      "Write and run basic Java programs",
      "Use classes and objects correctly",
      "Solve simple problems with loops and conditionals",
    ],
    requirements: ["A JDK installed", "A code editor or IDE"],
    tags: ["java", "programming", "oop", "backend", "youtube"],
    lessons: [
      {
        title: "Java for beginners",
        video: "eIrMbAQSU34",
        duration: 58,
      },
    ],
  },
  {
    slug: "cybersecurity-essentials",
    title: "Cybersecurity Essentials",
    subtitle: "Understand threats, risks and everyday defenses.",
    description:
      "A practical introduction to cybersecurity. Learn common attack types, how to spot phishing, and the habits that protect accounts and data.",
    category: "Security",
    level: "beginner",
    price: 0,
    discount: 0,
    educator: educators.baivabAlt,
    objectives: [
      "Recognize common security threats",
      "Apply strong account and data habits",
      "Explain basic risk and defense concepts",
    ],
    requirements: ["No security background required"],
    tags: ["security", "cybersecurity", "privacy", "it", "youtube"],
    lessons: [
      {
        title: "Introduction to cybersecurity",
        video: "inWWhr5tnEA",
        duration: 40,
      },
    ],
  },
];

let created = 0;
let skipped = 0;
let repaired = 0;

// Corrections for video IDs that were replaced after the first seed run.
// Keeps an already-seeded database in sync when this script is re-run.
const replacedVideoIds = {
  "3nN_QLpJzXg": "3c-iBn73dDE",
  eirmbaqSU34: "eIrMbAQSU34",
};

const fixVideoUrl = (url = "") =>
  url.replace(/(v=|vi\/)([A-Za-z0-9_-]{11})/g, (match, prefix, id) => {
    const replacement = replacedVideoIds[id];
    return replacement ? `${prefix}${replacement}` : match;
  });

for (const item of courses) {
  const exists = await Course.exists({ courseTitle: item.title });
  if (exists) {
    const course = await Course.findOne({ courseTitle: item.title });
    let changed = false;

    const preview = fixVideoUrl(course.previewVideoUrl || "");
    if (preview !== (course.previewVideoUrl || "")) {
      course.previewVideoUrl = preview;
      changed = true;
    }

    const thumbnail = fixVideoUrl(course.courseThumbnail || "");
    if (thumbnail !== (course.courseThumbnail || "")) {
      course.courseThumbnail = thumbnail;
      changed = true;
    }

    course.courseContent.forEach((chapter) => {
      chapter.chapterContent.forEach((lesson) => {
        const url = fixVideoUrl(lesson.lectureUrl || "");
        if (url !== (lesson.lectureUrl || "")) {
          lesson.lectureUrl = url;
          changed = true;
        }
      });
    });

    if (changed) {
      await course.save();
      repaired += 1;
      console.log(`Fixed video links: ${item.title}`);
    }

    skipped += 1;
    console.log(`Already present: ${item.title}`);
    continue;
  }

  const firstVideo = item.lessons[0].video;
  const chapterContent = item.lessons.map((lesson, lessonIndex) => ({
    lectureId: `${item.slug}-lesson-${lessonIndex + 1}`,
    lectureTitle: lesson.title,
    lectureDescription: `YouTube lesson: ${lesson.title}`,
    lectureDuration: lesson.duration,
    lectureUrl: youtubeUrl(lesson.video),
    videoSource: "youtube",
    isPreviewFree: lessonIndex === 0,
    lectureOrder: lessonIndex + 1,
    quiz: makeQuiz(item.slug, lesson.title, lessonIndex + 1),
    resources: [],
  }));

  await Course.create({
    courseTitle: item.title,
    courseSubtitle: item.subtitle,
    courseDescription: `<p>${item.description}</p><p>This course includes ${item.lessons.length} YouTube lesson${
      item.lessons.length === 1 ? "" : "s"
    }. Watch each lesson, complete the short quiz, and build your own example afterwards.</p>`,
    courseThumbnail: youtubeThumb(firstVideo),
    educator: item.educator,
    category: item.category,
    level: item.level,
    language: "English",
    objectives: item.objectives,
    requirements: item.requirements,
    tags: ["it", "youtube", item.slug, ...item.tags],
    previewVideoUrl: youtubeUrl(firstVideo),
    status: "published",
    visibility: "public",
    isPublished: true,
    isFree: item.price === 0,
    coursePrice: item.price,
    discount: item.discount,
    enrollmentCount: 0,
    ratingAverage: 0,
    ratingCount: 0,
    classMode: "recorded",
    courseMode: "online",
    venue: "",
    courseContent: [
      {
        chapterId: `${item.slug}-chapter-1`,
        chapterOrder: 1,
        chapterTitle: "Course videos",
        chapterContent,
      },
    ],
  });

  created += 1;
  console.log(`Created: ${item.title}`);
}

console.log(
  `IT course seed complete. Created: ${created}, skipped: ${skipped}, repaired: ${repaired}.`
);
await mongoose.disconnect();

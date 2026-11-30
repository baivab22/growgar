<p align="center">
  <img src="./client/src/assets/growgar.png" width="120" alt="Growgar Logo" />
</p>

<br>

# 🎓 Growgar - Full-Stack Learning Management System

<p align="center">
  <img src="https://img.shields.io/badge/React-19.1.1-61DAFB?logo=react&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/MongoDB-8.18.3-47A248?logo=mongodb&logoColor=white" />
  <img src="https://img.shields.io/badge/Local%20Auth-Node-339933?logo=node.js&logoColor=white" />
</p>

[![Live Demo](https://img.shields.io/badge/demo-live-success)](https://growgar.vercel.app)
[![Backend](https://img.shields.io/badge/backend-deployed-blue)](https://lmsbackend-alpha.vercel.app)

> A production-ready MERN Learning Management System with role-based workflows, Paid courses verified through manual UPI QR payments, quizzes, certificates, live sessions, and real-time progress tracking.

## Project Overview

Growgar is a comprehensive LMS platform that enables educators to create and share free or paid courses while providing students with an engaging learning experience. It supports YouTube-embedded and Cloudinary-hosted video content, live sessions, quizzes, certificates, and a local HMAC signed-token session. Paid courses use a manual UPI QR flow: the learner scans a QR, uploads a payment screenshot, and an admin approves or rejects the proof before enrollment is activated.

## Screenshots/Demo

![Screenshot 1](./Screenshots/hero_desktop_authenticated.png)

![Screenshot 2](./Screenshots/player_desktop.png)

![Screenshot 3](./Screenshots/myCourses_mobile.png)

![Screenshot 4](./Screenshots/add_lecture_desktop.png)

**Live Demo:** [https://growgar.vercel.app](https://growgar.vercel.app)

## 📚 Table of Contents

- [✨ Key Features](#-key-features)
- [🏗️ System Architecture](#️-system-architecture)
- [🎯 Technical Highlights](#-technical-highlights)
- [📂 Project Structure](#-project-structure)
- [🚀 Getting Started](#-getting-started)
  - [Manual QR payment flow](#-manual-qr-payment-flow)
  - [Tests](#-tests)
- [📈 What I Learned](#-what-i-learned)
- [🎓 Key Takeaways](#-key-takeaways)
- [🔮 Future Enhancements](#-future-enhancements)
- [🤝 Contributing](#-contributing)
- [📝 License](#-license)
- [👨‍💻 Author](#-author)
- [🙏 Acknowledgments](#-acknowledgments)
- [📧 Contact](#-contact)

---

## ✨ Key Features

### For Students

- 🔐 **Local Sign-In** - Simple name/email session with a signed token (no external auth provider)
- 📚 **Course Browsing** - Explore courses with advanced filtering
- 🎥 **Adaptive Video Streaming** - Smooth playback with buffering indicators
- 📊 **Progress Tracking** - Track completion status for each lecture
- ⭐ **Course Ratings** - Rate and review completed courses
- 🎉 **Free & Paid Courses** - Instant enrollment for free courses; QR checkout for paid ones
- 💳 **QR Payment Checkout** - Scan a UPI QR, copy the UPI ID, and upload payment proof
- 🧾 **Purchase History** - Track order status, upload new proof after rejection, and cancel orders
- 🏆 **Certificates & Quizzes** - Unlock a verifiable certificate after progress and quiz thresholds
- 📱 **Responsive Design** - Works seamlessly on all devices

### For Educators

- 📝 **Course Creation** - Intuitive course builder with rich text editor
- 🎬 **Flexible Video Uploads** - Support for YouTube URLs and direct video uploads
- 👥 **Enrollment Dashboard** - Track student enrollments and courses
- 📊 **Student Analytics** - Monitor student engagement and progress
- 📈 **Performance Metrics** - Real-time analytics on course performance
- 👥 **Course Enrollments** - See learners and progress without handling payments
- 🏷️ **Pricing Controls** - Set course price and discount with server-side validation

### For Administrators

- 🛠️ **User Management** - Role-based access control (Student/Educator/Admin)
- 📊 **Platform Analytics** - Overview of users, courses, certificates and approved revenue
- 💳 **Payment Verification Queue** - Review screenshots, approve or reject with notes
- ⚙️ **Payment Settings** - UPI ID, account name, currency, instructions, custom QR upload
- 🔒 **Production Hardening** - Helmet security headers, configurable CORS, rate limits and safe error responses

---

## 🏗️ System Architecture

### Tech Stack

**Frontend:**

- ⚛️ **React 19.1.1** - Latest React with improved performance
- 🎨 **Tailwind CSS 3.4.17** - Utility-first styling with PostCSS
- 🛣️ **React Router DOM 7.9.1** - Client-side routing
- 📡 **Axios 1.12.2** - HTTP client for API calls
- 🔔 **React Toastify 11.0.5** - Toast notifications
- 🎬 **React YouTube 10.1.0** - YouTube video embedding
- 📝 **Quill 2.0.3** - Rich text editor for course descriptions
- ⭐ **React Simple Star Rating 5.1.7** - Course rating component
- 📊 **RC Progress 4.0.0** - Progress bars for course completion
- 🎭 **Framer Motion 12.23.24** - Smooth animations
- ⏰ **Humanize Duration 3.33.1** - Format video durations
- 🪟 **Reactjs Popup 2.0.6** - Modal components
- 🔐 **Local Auth Context** - Signed session tokens stored in the browser
- 🔳 **qrcode.react** - Fallback QR rendering on the checkout page
- ⚡ **Vite 7.1.2** - Fast build tool and dev server

**Backend:**

- 🟢 **Node.js & Express 5.1.0** - RESTful API server
- 🍃 **MongoDB & Mongoose 8.18.3** - NoSQL database & ODM
- 🔐 **HMAC Session Tokens** - Node crypto based local authentication
- ☁️ **Cloudinary 2.7.0** - Video/image hosting & optimization
- 📦 **Multer 2.0.2** - File upload handling
- ✅ **Validator 13.15.15** - Input validation
- 🌐 **CORS 2.8.5** - Cross-origin resource sharing
- 🛡️ **Helmet & Express Rate Limit** - Security headers and brute-force protection
- 🔳 **QRCode** - Server-generated UPI QR codes
- 🧪 **Node Test Runner & Supertest** - Integration tests for roles and payments
- 🔧 **Nodemon 3.1.10** - Development auto-restart

**DevOps & Tools:**

- 🚀 **Vercel** - Serverless deployment (frontend & backend)
- 🔄 **Git & GitHub** - Version control
- 🎨 **ESLint 9.33.0** - Code linting
- 📦 **PostCSS 8.5.6** - CSS processing
- 🔑 **dotenv 17.2.3** - Environment variable management

---

## 🎯 Technical Highlights

### 1. Video Streaming Optimization

**The Challenge:**
Initially, videos were laggy when seeking (clicking on the timeline). Users experienced long buffering times and poor playback quality.

**The Solution:**
Implemented Cloudinary's adaptive streaming with optimized transformations:

```javascript
// Cloudinary upload with streaming profile
formData.append("eager", "sp_hd/q_auto:good,f_auto");
formData.append("eager_async", "true");

// URL transformation for existing videos
const optimizedUrl = `${baseUrl}/sp_hd/q_auto,f_auto/${videoPath}`;
```

**Impact:**

- ✅ 70% faster seeking times
- ✅ 50% reduction in bandwidth usage
- ✅ Smooth HD streaming on all devices

### 2. Dual Video Upload System

**YouTube Integration:**

```javascript
// YouTube URL validation and embedding
const isValidYouTubeUrl = (url) => {
  const pattern = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+/;
  return pattern.test(url);
};
```

**Cloudinary Direct Upload:**

```javascript
// Chunked upload with progress tracking
const uploadToCloudinary = async (file) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("chunk_size", "6000000"); // 6MB chunks

  return axios.post(cloudinaryUrl, formData, {
    onUploadProgress: (e) => {
      const progress = Math.round((e.loaded * 100) / e.total);
      setUploadProgress(progress);
    },
  });
};
```

**Benefits:**

- 🎥 Flexibility for educators (YouTube or upload)
- 📦 No storage limits with YouTube option
- 🎯 Full control with Cloudinary uploads
- 💰 Cost optimization based on needs

### 3. Local Authentication Implementation

The app uses a lightweight local session instead of an external auth provider:

- 🔐 Name + email sign-in; the server returns an HMAC-signed token
- 💾 Session stored in `localStorage`, sent as `Authorization: Bearer <token>`
- 🎭 Student/educator roles carried in the signed token
- 🚀 No publishable key, secret key, or third-party dashboard required

**Implementation:**

```javascript
// server/controllers/authController.js
const token = signToken({ _id, name, email, role: "student" });
```

Protected routes verify the signature in `server/middlewares/authMiddleware.js`.

### 4. Advanced Routing Architecture

**Route Protection:**

```javascript
// Role-based route protection
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { userData } = useAuth();

  if (!userData) return <Navigate to="/login" />;
  if (!allowedRoles.includes(userData.role)) {
    return <Navigate to="/unauthorized" />;
  }

  return children;
};
```

### 5. Free Course Enrollment

Enrollment is a single API call - there is no checkout, payment intent, or webhook:

```javascript
// server/controllers/userController.js
await Enrollment.findOneAndUpdate(
  { userId, courseId },
  { $setOnInsert: { userId, courseId } },
  { upsert: true, new: true }
);
```

**Behaviour:**

- ✅ Duplicate enrollments are prevented
- ✅ Both the user and course enrollment lists are updated
- ✅ Educator dashboards count enrollments instead of revenue
- ✅ If MongoDB is offline, the browser saves enrollments locally so the demo stays usable

### 6. Empty State Management

**Reusable Component:**

```javascript
<EmptyState
  imageSrc="graduation"
  title="No Enrollments Yet"
  description="Browse our catalog and start learning!"
  actionLabel="Browse Courses"
  onAction={() => navigate("/courses")}
/>
```

**Impact on UX:**

- 🎨 Consistent design across the platform
- 🦘 Clear call-to-actions for users
- 😊 Friendly, encouraging messaging
- 📱 Device-agnostic SVG icons (no emoji issues)

---

## 📂 Project Structure

```
MERN_LMS/
├── client/                     # Frontend React application
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/         # Reusable components (EmptyState, VideoPlayer)
│   │   │   ├── students/       # Student-specific UI (Footer, Loading)
│   │   │   └── educator/       # Educator-specific UI (CourseForm, Analytics)
│   │   ├── pages/
│   │   │   ├── student/        # Student pages (MyEnrollments, Checkout, Payments, Player)
│   │   │   ├── educator/       # Educator pages (Dashboard, MyCourses)
│   │   │   └── common/         # Shared pages (Home, CourseDetails)
│   │   ├── context/            # React Context providers
│   │   │   ├── AppContext.jsx  # Global app state
│   │   │   ├── AuthContext.jsx # Authentication state
│   │   │   └── EnrollmentContext.jsx # Enrollment management
│   │   ├── hooks/              # Custom React hooks
│   │   │   └── useCourseData.js
│   │   ├── utils/              # Helper functions
│   │   │   └── courseHelpers.js
│   │   ├── assets/             # Static assets (images, icons)
│   │   ├── App.jsx             # Main app component
│   │   └── main.jsx            # Entry point
│   ├── public/
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── package.json
├── server/                     # Backend Node.js application
│   ├── models/                 # MongoDB schemas
│   │   ├── User.js
│   │   ├── Course.js
│   │   ├── Enrollment.js
│   │   ├── CourseProgress.js
│   │   ├── Payment.js
│   │   └── PaymentSettings.js
│   ├── routes/                 # API routes
│   │   ├── authRoutes.js
│   │   ├── courseRoutes.js
│   │   ├── paymentRoutes.js
│   │   ├── adminRoutes.js
│   │   ├── userRoutes.js
│   │   └── educatorRoutes.js
│   ├── controllers/            # Route handlers
│   │   ├── authController.js   # Local sessions
│   │   ├── paymentController.js
│   │   └── adminPaymentController.js
│   ├── middlewares/            # Custom middleware
│   │   └── authMiddleware.js
│   ├── configs/                # Configuration files
│   │   ├── mongodb.js
│   │   ├── cloudinary.js
│   │   └── multer.js
│   ├── utils/                  # Pricing, QR and payment helpers
│   ├── app.js                  # Express app (middleware + routes)
│   ├── server.js               # Entry point
│   ├── tests/                  # Node test runner integration suite
│   ├── .env                    # Environment variables
│   └── package.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- MongoDB Atlas connection string (the app can start without it, but course/user data needs it)
- Cloudinary account (only for thumbnail uploads)

### Installation

**1. Clone the repository:**

```bash
git clone https://github.com/amzilox/MERN_LMS.git
cd MERN_LMS
```

**2. Install dependencies:**

```bash
# Frontend
cd client
npm install

# Backend
cd ../server
npm install
```

**3. Environment Variables:**

> Separate `.env` files live in the `client` and `server` folders. Creating the client file is optional if you use the defaults below.

**Frontend (client/.env):**

```env
VITE_BACKEND_URL=http://localhost:5001
VITE_CURRENCY=NPR
VITE_MAX_STARS=5
VITE_CLOUDINARY_NAME=your_cloud_name
VITE_CLOUDINARY_UPLOAD_PRESET=your_preset

# Same Google OAuth "Web client ID" as GOOGLE_CLIENT_ID on the server
VITE_GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
```

**Backend (server/.env):**

```env
PORT=5000
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/lms
AUTH_SECRET=replace-with-a-random-string
ADMIN_EMAIL=admin@example.com
CLOUDINARY_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_SECRET_KEY=your_api_secret

# Payment (manual UPI QR verification)
PAYMENT_UPI_ID=growgar@okhdfcbank
PAYMENT_ACCOUNT_NAME=Growgar
PAYMENT_BANK_NAME=HDFC Bank
PAYMENT_CURRENCY=NPR

# Live classes (server-to-server meeting creation)
ZOOM_ACCOUNT_ID=
ZOOM_CLIENT_ID=
ZOOM_CLIENT_SECRET=
ZOOM_USER_ID=me

# Google Meet via Google Calendar. Share the target calendar with this service
# account and set GOOGLE_CALENDAR_ID to that calendar's address (or "primary"
# for the service account's own calendar). Escape PEM newlines as \n.
GOOGLE_CALENDAR_ID=primary
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY=

# Comma-separated production origins, e.g. https://growgar.vercel.app
CORS_ORIGINS=http://localhost:5173
```

> The server starts even if `MONGODB_URI` is unreachable and retries every 30 seconds. Check `/api/health` for the current database status.

> `ADMIN_EMAIL` is the single main admin account: sign up or sign in with that email to get admin access. Other users are students, and the admin can promote them to course creators (educators) from `/admin`. Payments are admin-only: educators create courses but never receive, configure, approve or make payments.

> **Google sign-in:** create an OAuth client of type *Web application* in the Google Cloud Console, add the app origin (`http://localhost:5173` locally) to **Authorized JavaScript origins**, and set both `GOOGLE_CLIENT_ID` (server) and `VITE_GOOGLE_CLIENT_ID` (client) to the same client ID. The Google button appears on the dedicated `/login` and `/signup` pages once the client value is set. New Google accounts follow the role chosen on `/signup`; existing accounts keep their current role.

> **Live vs recorded classes:** new courses use one of two types — *Recorded* (self-paced video lessons, each with its own quiz) or *Live* (scheduled Google Meet sessions). Older courses that combine both formats still display as “Live + recorded”. When creating or editing a live session, **Create Google Meet** calls the Google Calendar API server-side, creates a Meet conference and stores the join link with the session. Join links are only returned to enrolled learners; host links and passcodes stay private. If Meet credentials are not configured, an educator can paste an existing Meet link manually instead. To enable automatic Meet creation, enable the Google Calendar API on a Google Cloud project, create a service account, download its JSON key, share the educator calendar with the service account email, and set `GOOGLE_CALENDAR_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` in `server/.env` (store the PEM with literal `\n` escapes).

> Courses include a quiz. A certificate is issued once a learner completes all lessons by passing each lesson quiz. Anyone can verify a certificate ID at `/verify-certificate`.

> Payment environment variables seed the initial settings when you run `npm run bootstrap:admin` or `npm run seed:demo`. Afterwards, admins edit live payment settings from `/admin` → **Payment settings**.

### 💳 Manual QR payment flow

1. An educator sets a course price and optional discount. Free courses still enroll instantly. Admin and educator accounts enroll in paid courses without checkout.
2. A learner opens a paid course and clicks **Pay & enroll**. The server creates one reusable order with a unique order number (for example `GG-20261128-A1B2C3D4`) and returns a QR generated from the configured UPI ID.
3. The learner scans the QR (or copies the UPI ID), enters the **order number as the payment reference/note**, pays, then uploads the confirmation screenshot and confirms the same reference.
4. The order moves to **submitted**. The learner can track it in `/payments`; only an admin sees it in `/admin` → **Payments**.
5. An admin compares the screenshot and reference with the order, then approves or rejects it with a note.
6. Approval grants enrollment idempotently and unlocks the course. Rejection keeps the course locked and lets the learner upload fresh proof on the same order.

Key safeguards: price and reference are snapshotted at checkout, the QR note contains the order number, only the order owner can upload proof, only JPG/PNG/WEBP up to 4 MB are accepted, a unique partial index prevents duplicate active orders, no client-side cache can grant paid access, and educator accounts have no checkout page, payment navigation, or payment-order API.

### 🧪 Tests

```bash
# Backend integration suite (uses a temporary local mongod or TEST_MONGODB_URI)
cd server
npm test

# Frontend quality checks
cd ../client
npm run lint
npm run build
```

The suite covers role enforcement, quiz-answer hiding, free vs paid enrollment, admin-only payments, QR configuration and order-number references, checkout reuse, proof validation, reject/resubmit/approve flow, enrollment activation, and certificate issuing.

**4. Run the application:**

```bash
# Backend (terminal 1)
cd server
npm run server

# Frontend (terminal 2)
cd client
npm run dev
```

> The app requires both servers to run concurrently. Make sure MongoDB Atlas and all environment variables are properly configured before testing.

**Optional setup scripts (server folder):**

```bash
npm run bootstrap:admin  # Promote ADMIN_EMAIL and seed payment settings
npm run seed:demo        # Create demo users, courses and payment settings
```

`bootstrap:admin` uses an existing account with `ADMIN_EMAIL`, or creates one when `ADMIN_PASSWORD` is provided.

**5. Access the application:**

- Frontend: http://localhost:5173 (Vite default)
- Backend: http://localhost:5001

---

## 📈 What I Learned

### React Mastery

- ✅ Advanced state management with Context API
- ✅ Custom hooks for reusable logic
- ✅ Component composition patterns
- ✅ Performance optimization techniques
- ✅ Error boundary implementation

### Full-Stack Integration

- ✅ RESTful API design principles
- ✅ Authentication vs Authorization
- ✅ Webhook handling and security
- ✅ File upload strategies
- ✅ Real-time data synchronization

### DevOps & Deployment

- ✅ Environment-specific configurations
- ✅ CORS and security headers
- ✅ Vercel deployment optimization
- ✅ Domain management
- ✅ Production debugging

### Best Practices Applied

- ✅ Clean code principles
- ✅ Component reusability
- ✅ Error handling patterns
- ✅ Loading states and UX feedback
- ✅ Responsive design
- ✅ Accessibility considerations

---

## 🎓 Key Takeaways

1. **Video streaming is complex** - Don't underestimate proper video optimization. Cloudinary's transformations saved the project.

2. **Authentication should fit the project** - A small signed-token session keeps local development simple and dependency-free.

3. **User feedback matters** - Loading indicators, empty states, and error messages significantly improve UX.

4. **Planning prevents problems** - Taking time to architect the system properly made development much smoother.

5. **Progressive enhancement** - Starting with MVP and adding features iteratively kept scope manageable.

---

## 🔮 Future Enhancements

- [ ] Automated payment gateway (Stripe/Razorpay) alongside manual UPI verification
- [ ] Scheduled payout reports and CSV export for admins
- [ ] Real-time chat between students and educators
- [ ] Assignments with file submissions and peer review
- [ ] Mobile app (React Native)
- [ ] AI-powered course recommendations

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📝 License

This project is licensed under the [MIT License](./LICENSE) - see the LICENSE file for details.

---

## 👨‍💻 Author

**Mohamed Hamza AMZIL**

- LinkedIn: [Med Hamza AMZIL](https://www.linkedin.com/in/med-hamza-amzil-a58338315)
- GitHub: [@amzilox](https://github.com/amzilox)

---

## 🙏 Acknowledgments

- [Cloudinary](https://cloudinary.com) - Video hosting
- [Vercel](https://vercel.com) - Deployment platform
- All open-source contributors

---

## 📧 Contact

For questions or feedback, reach out at: amzilhamza45@gmail.com

---

**⭐ If you find this project helpful or inspiring, please consider giving it a star to support my work!**

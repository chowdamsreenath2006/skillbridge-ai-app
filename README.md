# SkillBridge AI — Smart Skill Gap Analyzer & Personalized Learning Platform

SkillBridge AI helps students preparing for target tech roles analyze their resumes, understand real job descriptions, identify prioritized skill gaps using semantic matching, eliminate redundant study, and follow a personalized week-by-week learning roadmap built from verified courses.

---

## Key Features

- **Dark Futuristic SaaS Dashboard** — Glassmorphism UI, neon cyan/blue/purple accents, responsive sidebar & mobile drawer, theme toggle, notifications, and live Recharts visualizations.
- **Real Resume Analyzer** — Drag-and-drop **PDF**, **DOCX**, or **TXT** upload powered by **PyMuPDF** and **python-docx**. Extracts skills, categories, confidence scores, education, projects, experience, and completeness score.
- **Job Description Analyzer** — 10 preset career benchmarks (`Software Developer`, `Data Scientist`, `Data Analyst`, `Machine Learning Engineer`, `Web Developer`, `AI Engineer`, `Cybersecurity Analyst`, `Cloud Engineer`, `DevOps Engineer`, `Business Analyst`) plus custom JD paste/PDF/DOCX upload with editable extracted skills.
- **Semantic Skill Gap Analysis** — Ontology-grounded synonym normalization (`ML = Machine Learning`, `JS = JavaScript`, `ReactJS = React`, `Data Viz = Data Visualization`, etc.), TF-IDF cosine similarity (with optional **Sentence Transformers**), Matched / Related / Missing classification, priority tagging (`Critical`, `High`, `Medium`, `Low`), and gap explanations.
- **Zero-Repetition Course Recommendation Engine** — Recommends curated courses with real verified URLs (Coursera, edX, Udemy, NPTEL, freeCodeCamp, Kaggle Learn, Microsoft Learn, Google Skills, AWS Skill Builder) while penalizing/excluding courses that repeat already-mastered skills.
- **Personalized Learning Roadmap** — Prerequisite-ordered weekly milestones with adjustable hours/week, completion checkboxes, auto-skill addition on completion, and progress tracking.
- **Skill Profile & Job Readiness Analytics** — Full CRUD skill management, proficiency levels, learning evidence, mastered tracking, historical readiness snapshots, and **Before vs After Learning** comparisons.
- **100% Local AI** — Works out of the box with zero paid API keys.

---

## Project Structure

```text
skillbridge-ai/
├── frontend/                 # React + TypeScript + Vite + Tailwind + Recharts + Framer Motion
│   ├── src/
│   │   ├── components/       # BrandLogo, StatCard, SkillBadge, CourseCard, EmptyState, Charts
│   │   ├── layouts/          # AppLayout (sidebar, topbar, search, theme toggle, mobile drawer)
│   │   ├── pages/            # Landing, Auth, Dashboard, Resume, Jobs, Gap, Courses, Roadmap, Skills, Analytics
│   │   ├── hooks/            # useAuth context & demo login
│   │   ├── services/         # Typed REST API client
│   │   ├── types/            # TypeScript interfaces
│   │   └── utils/            # cn helper & Markdown report exporters
│   └── package.json
├── backend/                  # FastAPI + SQLAlchemy + Pydantic + SQLite + AI/NLP engine
│   ├── app/
│   │   ├── api/              # auth, resume, jobs, skills, courses, roadmap, dashboard, analytics
│   │   ├── ai/               # ontology, parser, extractor, matcher, recommender, roadmap_engine
│   │   ├── models/           # SQLAlchemy relational models (13 tables)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # auth_service, seed_service, analytics_service
│   │   └── utils/            # File upload validation & private storage security
│   ├── datasets/             # skills_ontology.json, courses_catalog.json, job_roles.json, sample_resume.txt
│   ├── requirements.txt
│   └── main.py
├── .env.example
└── README.md
```

---

## Setup & Run Instructions (Windows / VS Code)

### 1. Backend Setup (Terminal 1)

```powershell
cd c:\Users\Asus\Desktop\sreenath\skillbridge-ai\backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

- API Base URL: `http://localhost:8000`
- Interactive Swagger Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`

*(The SQLite database `skillbridge.db`, 10 preset job roles, curated courses, skill categories, and demo student account are seeded automatically on first launch.)*

### 2. Frontend Setup (Terminal 2)

```powershell
cd c:\Users\Asus\Desktop\sreenath\skillbridge-ai\frontend
npm.cmd install
npm.cmd run dev
```

*(If PowerShell allows script execution, `npm install` and `npm run dev` also work.)*

- Frontend URL: `http://localhost:5173`

### 3. Optional: Demo Account

Click **"Try Demo"** / **"Explore Instant Demo Dashboard"** on the homepage or sign in with:
- Email: `demo@skillbridge.ai`
- Password: `DemoPassword123!`

Or register a brand new student account with isolated data.

---

## Optional: Enable Sentence Transformers

The application runs fast and locally with `TF-IDF + Cosine Similarity + Curated Ontology`. To enable dense embeddings via `sentence-transformers`:

```powershell
python -m pip install sentence-transformers
```

Then copy `.env.example` to `.env` and set:

```env
ENABLE_SENTENCE_TRANSFORMERS=true
```

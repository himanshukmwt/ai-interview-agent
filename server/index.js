import dotenv from "dotenv";
dotenv.config();
import express from "express";

import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

import connectDB from "./config/connectDB.js";
import authRouter from "./routes/authRoutes.js";
import userRouter from "./routes/userRoutes.js";
import interviewRouter from "./routes/interviewRoutes.js";
import dashboardRouter from "./routes/dashboardRoutes.js";
// import transcribeRoute from './routes/transcribe.js';

import cookieParser from "cookie-parser";

const app = express();

app.set("trust proxy", 1);

app.use(helmet());

const PORT = process.env.PORT || 8007;
const allowedOrigins = ( "http://localhost:5173") //process.env.CLIENT_URL ||
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use(generalLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());


app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api/interview", interviewRouter);
app.use("/api/dashboard", dashboardRouter);
// app.use('/api', transcribeRoute);

app.use((err, req, res, next) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "File size must be under 5MB" });
  }
  if (err?.message === "Only PDF files are allowed") {
    return res.status(400).json({ message: err.message });
  }
  if (err?.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "CORS origin not allowed" });
  }
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }
  console.error("Unhandled error:", err);
  return res.status(err?.status || 500).json({ message: "Internal server error" });
});

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server started on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
import "dotenv/config";
import express from "express";
import cors from 'cors';
import cookieParser from "cookie-parser";
import sequelize from "./utils/database.js";
import routes from "./routes/routes.js";
import { startReminderEmails } from "./controllers/notifications.js";

const PORT = process.env.PORT || 5000;
const app = express();

// Allowed browser origins. Add more with CLIENT_ORIGIN (comma separated).
const allowedOrigins = [
  'https://job-tracker-gilt.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',').map((o) => o.trim()) : []),
];

const corsOptions = {
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); 
app.use(express.json());
app.use(cookieParser());

app.get("/health", (req, res) => res.status(200).send("OK"));

app.use("/uploads", express.static("uploads"));
app.use('/api', routes);

app.use((err, req, res, next) => {
  if (err) return res.status(err.status || 400).json({ error: err.message });
  next();
});

sequelize
  .sync()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      // Reminder emails were defined but never started, so none were ever sent.
      startReminderEmails();
    });
  })
  .catch(err => console.error(err));

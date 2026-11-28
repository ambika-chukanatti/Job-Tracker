import fs from "fs";
import path from "path";
import { Op } from "sequelize";
import { Job, Company } from "../models/association.js";
import sequelize from "../utils/database.js";

const STATUSES = ["Bookmarked", "Applied", "No Response", "Not Selected", "I Withdrew", "Interviewing", "Negotiating", "Accepted"];
// Only these columns may be used for ?sortBy= (an unknown column made the query fail with a 500)
const SORTABLE = ["id", "job_title", "company_name", "salary", "location", "status", "deadline", "date_applied", "follow_up"];

const removeUpload = (filename) => {
  if (!filename) return;
  // basename() so a stored value can never point outside the uploads folder
  fs.promises.unlink(path.join("uploads", path.basename(filename))).catch(() => {});
};

// Checks the fields the database requires, and that the company belongs to this user.
// Returns { error } or { company, salary }.
const validateJob = async ({ company_id, job_title, status, salary }, user_id) => {
  if (!job_title?.trim()) return { error: "Job title is required." };
  if (!STATUSES.includes(status)) return { error: "Please select a status." };

  const company = Number.isInteger(Number(company_id)) && Number(company_id) > 0
    ? await Company.findOne({ where: { id: company_id, user_id } })
    : null;
  if (!company) return { error: "Please select a company." };

  const salaryNumber = salary === "" || salary === undefined || salary === null ? 0 : Number(salary);
  if (!Number.isFinite(salaryNumber) || salaryNumber < 0) return { error: "Salary must be a number." };

  return { company, salary: salaryNumber };
};

// FormData sends everything as strings, so empty dates arrive as ""
const toDate = (v) => (v === "" || v === "null" || v === undefined ? null : v);
// Same idea for times ("17:30"): empty means "no time set"
const toTime = (v) => (v === "" || v === "null" || v === undefined ? null : v);

export const createJob = async (req, res) => {
  try {
    const user_id = req.user.id;

    const {
      company_id, job_title, job_url, company_name, location, salary,
      job_description, status, notes, deadline, deadline_time, date_applied, follow_up, follow_up_time,
    } = req.body;

    const checked = await validateJob(req.body, user_id);
    if (checked.error) {
      removeUpload(req.file?.filename); // multer already saved the file
      return res.status(400).json({ error: checked.error });
    }

    const job = await Job.create({
      user_id,
      company_id: checked.company.id,
      job_title: job_title.trim(),
      job_url: job_url ?? "",
      company_name: checked.company.company_name,
      location: location ?? "",
      salary: checked.salary,
      job_description,
      status,
      notes,
      resume: req.file ? req.file.filename : null,
      deadline: toDate(deadline),
      deadline_time: toTime(deadline_time),
      date_applied: toDate(date_applied),
      follow_up: toDate(follow_up),
      follow_up_time: toTime(follow_up_time),
    });

    res.status(201).json({ message: "Job created successfully", job });
  } catch (error) {
    removeUpload(req.file?.filename);
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

export const getJobsByUser = async (req, res) => {
  try {
    const user_id = req.user.id;
    const { filter, search, sortBy, order } = req.query;

    // Initialize whereClause with user_id
    const whereClause = { user_id };

    // Filtering by status
    if (filter && filter.toLowerCase() !== "all") {
      whereClause.status = { [Op.eq]: filter };
    }

    // Searching across multiple fields
    if (search) {
      whereClause[Op.or] = [
        { job_title: { [Op.like]: `%${search}%` } },
        { company_name: { [Op.like]: `%${search}%` } },
        { location: { [Op.like]: `%${search}%` } },
        { status: { [Op.like]: `%${search}%` } },
        sequelize.where(sequelize.cast(sequelize.col("salary"), "CHAR"), {
          [Op.like]: `%${search}%`,
        }),
        sequelize.where(sequelize.fn("DATE_FORMAT", sequelize.col("deadline"), "%Y-%m-%d"), {
          [Op.like]: `%${search}%`,
        }),
        sequelize.where(sequelize.fn("DATE_FORMAT", sequelize.col("date_applied"), "%Y-%m-%d"), {
          [Op.like]: `%${search}%`,
        }),
        sequelize.where(sequelize.fn("DATE_FORMAT", sequelize.col("follow_up"), "%Y-%m-%d"), {
          [Op.like]: `%${search}%`,
        }),
      ];
    }

    const orderClause = [];
    orderClause.push([SORTABLE.includes(sortBy) ? sortBy : "id", order === "desc" ? "DESC" : "ASC"]);

    // Fetch jobs from the database
    const jobs = await Job.findAll({
      where: whereClause,
      order: orderClause,
    });

    res.json(jobs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
};

export const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;

    const job = await Job.findOne({
      where: { id, user_id },
      include: [Company], // not User: that would send the password hash to the browser
    });

    if (!job) {
      return res.status(404).json({ message: "Job not found." });
    }

    res.json(job);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

export const updateJob = async (req, res) => {
  try {
    const user_id = req.user.id;

    // The id comes from the URL (PUT /job/:id), not from the request body
    const { id } = req.params;
    const {
      company_id, job_title, job_url, location,
      job_description, status, notes, deadline, deadline_time, date_applied, follow_up, follow_up_time,
    } = req.body;

    // Only the owner can update a job
    const job = await Job.findOne({ where: { id, user_id } });
    if (!job) {
      removeUpload(req.file?.filename);
      return res.status(404).json({ message: "Job not found." });
    }

    const checked = await validateJob({ ...req.body, company_id: company_id || job.company_id }, user_id);
    if (checked.error) {
      removeUpload(req.file?.filename);
      return res.status(400).json({ error: checked.error });
    }

    const updates = {
      job_title: job_title.trim(),
      job_url: job_url ?? "",
      company_id: checked.company.id,
      company_name: checked.company.company_name,
      location: location ?? "",
      salary: checked.salary,
      job_description,
      status,
      notes,
      deadline: toDate(deadline),
      deadline_time: toTime(deadline_time),
      date_applied: toDate(date_applied),
      follow_up: toDate(follow_up),
      follow_up_time: toTime(follow_up_time),
    };

    // Only replace the resume when a new file was uploaded
    const oldResume = job.resume;
    if (req.file) updates.resume = req.file.filename;

    await job.update(updates);
    if (req.file) removeUpload(oldResume); // don't leave the replaced file on disk

    res.json({ message: "Job updated successfully", job });
  } catch (error) {
    removeUpload(req.file?.filename);
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

export const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;

    const job = await Job.findOne({ where: { id, user_id } });
    if (!job) {
      return res.status(404).json({ message: "Job not found." });
    }

    await job.destroy();
    removeUpload(job.resume);
    res.json({ message: "Job deleted successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};
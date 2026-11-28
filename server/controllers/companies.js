import fs from "fs";
import path from "path";
import { Company, Job } from "../models/association.js";

const REQUIRED = ["company_name", "industry", "company_size", "company_type", "location", "website", "year_founded"];

// company_size / year_founded are INTEGER columns, so "" would be a database error.
const validate = (body) => {
  for (const key of REQUIRED) {
    if (body[key] === undefined || body[key] === null || String(body[key]).trim() === "") {
      return `${key.replace(/_/g, " ")} is required.`;
    }
  }
  if (!Number.isInteger(Number(body.company_size)) || Number(body.company_size) < 0) {
    return "Company size must be a whole number.";
  }
  const year = Number(body.year_founded);
  if (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear()) {
    return "Enter a valid year founded.";
  }
  return null;
};

const pick = (b) => ({
  company_name: b.company_name,
  industry: b.industry,
  company_size: b.company_size,
  company_type: b.company_type,
  location: b.location,
  website: b.website,
  year_founded: b.year_founded,
});

/**
 * Create a Company
 */
export const createCompany = async (req, res) => {
  try {
    const user_id = req.user.id;
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const company = await Company.create({ user_id, ...pick(req.body) });

    res.status(201).json({ message: "Company created successfully", company });
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get Companies by User ID
 */
export const getCompaniesByUser = async (req, res) => {
  try {
    const user_id = req.user.id;
    const companies = await Company.findAll({ where: { user_id } });

    // A new user with no companies is normal: return [] instead of a 404,
    // which made the dashboard show a "Failed to load companies" toast.
    res.json(companies);
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get Company by ID (only the owner can read it)
 */
export const getCompanyById = async (req, res) => {
  try {
    const { id } = req.params;
    // No include: [User] here, it leaked the owner's password hash
    const company = await Company.findOne({ where: { id, user_id: req.user.id } });

    if (!company) {
      return res.status(404).json({ message: "Company not found." });
    }

    res.json(company);
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message });
  }
};

/**
 * Update Company (only the owner can update it)
 */
export const updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const company = await Company.findOne({ where: { id, user_id } });
    if (!company) {
      return res.status(404).json({ message: "Company not found." });
    }

    await company.update(pick(req.body));

    // Jobs store a copy of the company name, so keep it in sync
    await Job.update({ company_name: company.company_name }, { where: { company_id: company.id, user_id } });

    res.json({ message: "Company updated successfully", company });
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message });
  }
};

/**
 * Delete Company (only the owner can delete it). Its jobs are deleted with it.
 */
export const deleteCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;
    const company = await Company.findOne({ where: { id, user_id } });

    if (!company) {
      return res.status(404).json({ message: "Company not found." });
    }

    // Remove uploaded resumes of the jobs that are about to be cascade-deleted
    const jobs = await Job.findAll({ where: { company_id: company.id, user_id }, attributes: ["resume"] });
    await company.destroy();
    jobs.forEach((j) => j.resume && fs.promises.unlink(path.join("uploads", path.basename(j.resume))).catch(() => {}));

    res.json({ message: "Company deleted successfully" });
  } catch (error) {
    console.log(error)
    res.status(500).json({ error: error.message });
  }
};

import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/user.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createUser = async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username?.trim() || !email?.trim() || !password) {
            return res.status(400).json({ error: "Username, email and password are required." });
        }
        if (!EMAIL_RE.test(email.trim())) {
            return res.status(400).json({ error: "Enter a valid email address." });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: "Password must be at least 6 characters." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({ 
            username: username.trim(),
            email: email.trim(),
            password: hashedPassword 
        });

        const token = jwt.sign({ userId: user.id },  process.env.SECRET_KEY, { expiresIn: "6h" });

        const data = {
            token: token,
            username: user.username,
            user_id: user.id
        }

        res.status(201).json({ message: "User created successfully", data });
    } catch (error) {
        if (error.name === "SequelizeUniqueConstraintError") {
            return res.status(409).json({ error: "An account with this email already exists." });
        }
        console.log(error)
        res.status(500).json({ error: error.message });
    }
};

const verifyUser = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: "Email and password are required." });
        }

        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const token = jwt.sign({ userId: user.id },  process.env.SECRET_KEY, { expiresIn: "6h" });

        const data = {
            token: token,
            username: user.username,
            user_id: user.id
        }

        res.status(200).json({ message: "Sign-in successful", data });
    } catch (error) {
        console.error("Error in verifyUser:", error);
        res.status(500).json({ error: error.message });
    }
};

const getUser = async (req, res) => {
    try {
        const id = req.user.id;
        const user = await User.findByPk(id);

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const data = {
            username: user.username,
            email: user.email
        }

        res.status(200).json(data);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: error.message });
    }
};

const deleteUser = async (req, res) => {
    try {
        // The route is DELETE /user (no :id), so use the authenticated user.
        // This also stops one user from deleting another account.
        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        await user.destroy();
        res.status(200).json({ message: "User deleted successfully" });
    } catch (error) {
        console.error("Error in deleteUser:", error);
        res.status(500).json({ error: error.message });
    }
};

const updateUser = async (req, res) => {
    try {
        const id = req.user.id;
        const { username, email, password } = req.body;

        const user = await User.findByPk(id);
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        // If password is provided, hash it before updating
        if (password) {
            if (password.length < 6) {
                return res.status(400).json({ error: "Password must be at least 6 characters." });
            }
            user.password = await bcrypt.hash(password, 10);
        }

        if (username?.trim()) user.username = username.trim();
        if (email?.trim()) {
            if (!EMAIL_RE.test(email.trim())) {
                return res.status(400).json({ error: "Enter a valid email address." });
            }
            user.email = email.trim();
        }

        await user.save();

        // Never send the password hash back to the browser
        res.status(200).json({
            message: "User updated successfully",
            user: { username: user.username, email: user.email },
        });
    } catch (error) {
        if (error.name === "SequelizeUniqueConstraintError") {
            return res.status(409).json({ error: "An account with this email already exists." });
        }
        console.error("Error in updateUser:", error);
        res.status(500).json({ error: error.message });
    }
};

export { createUser, deleteUser, updateUser, getUser, verifyUser };


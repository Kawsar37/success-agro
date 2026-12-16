import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { User, IUser } from "../models/User.js";
import { SalesOfficer } from "../models/SalesOfficer.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { AuthRequest } from "../middlewares/auth.js";
import { logAuditEvent } from "../utils/auditLogger.js";

const generateToken = (user: IUser): string => {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      role: user.role,
      name: user.name,
      salesOfficerProfile: user.salesOfficerProfile,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as any }
  );
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const identifier = (req.body.phone || req.body.email || req.body.identifier || "").toString().trim();
    const { password } = req.body;

    if (!identifier || !password) {
      throw new ApiError(400, "Please provide phone number or email and password");
    }

    const cleanIdentifier = identifier.replace(/[\s-]/g, "");
    const user = await User.findOne({
      $or: [
        { phone: cleanIdentifier },
        { phone: cleanIdentifier.startsWith("0") ? "+88" + cleanIdentifier : cleanIdentifier },
        { phone: cleanIdentifier.startsWith("+88") ? cleanIdentifier.slice(3) : cleanIdentifier },
        { email: identifier.toLowerCase() },
      ],
    })
      .select("+password")
      .populate("salesOfficerProfile");

    if (!user || !(await user.comparePassword(password))) {
      throw new ApiError(401, "Invalid phone number or password");
    }

    if (!user.isActive) {
      throw new ApiError(403, "Your account has been deactivated. Contact administration.");
    }

    const token = generateToken(user);

    const isProduction = env.NODE_ENV === "production";

    // Set secure HTTP-only cookie (SameSite=None required for cross-site frontend/backend deployment)
    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    await logAuditEvent({
      userId: (user._id as any).toString(),
      userName: user.name,
      action: "LOGIN",
      module: "AUTH",
      ipAddress: req.ip,
    });

    const userObj = user.toObject();
    delete (userObj as any).password;

    res.status(200).json(
      ApiResponse.success(
        {
          token,
          user: userObj,
        },
        "Login successful"
      )
    );
  } catch (error) {
    next(error);
  }
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  const isProduction = env.NODE_ENV === "production";
  res.clearCookie("token", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
  });
  res.status(200).json(ApiResponse.success(null, "Logged out successfully"));
};

export const getMe = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user?._id)
      .populate({
        path: "salesOfficerProfile",
        populate: { path: "territory" },
      });

    if (!user) {
      throw new ApiError(404, "User not found");
    }

    res.status(200).json(ApiResponse.success(user));
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      throw new ApiError(400, "Please provide current and new password");
    }
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      throw new ApiError(400, "New password must be at least 8 characters long");
    }
    if (newPassword === currentPassword) {
      throw new ApiError(400, "New password must be different from the current password");
    }

    const user = await User.findById(req.user?._id).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) {
      throw new ApiError(400, "Incorrect current password");
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json(ApiResponse.success(null, "Password updated successfully"));
  } catch (error) {
    next(error);
  }
};

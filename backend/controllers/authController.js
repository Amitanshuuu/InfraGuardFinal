import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { User } from '../models/User.js';

const buildAuthToken = (user) =>
  jwt.sign(
    {
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '7d',
      subject: user._id.toString()
    }
  );

export const register = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }

  try {
    const { name, email, password, role } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: 'Email already in use' });
    }

    const user = await User.create({ name, email, password, role });
    const token = buildAuthToken(user);

    return res.status(201).json({
      token,
      user: user.toJSON()
    });
  } catch (error) {
    return next(error);
  }
};

export const login = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }

  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await user.isPasswordMatch(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = buildAuthToken(user);

    return res.json({
      token,
      user: user.toJSON()
    });
  } catch (error) {
    return next(error);
  }
};

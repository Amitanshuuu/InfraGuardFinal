// TEMP: restored by automation — verify and remove if needed
import { validationResult, body, param } from 'express-validator';
import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';
import { Comment } from '../models/Comment.js';
import { User } from '../models/User.js';
import { recordActionAndPoints } from '../services/gamificationService.js';
import { ACTION_TYPES } from '../constants/gamification.js';

export const createCommentValidation = [
  body('issueId').isMongoId().withMessage('Valid issueId is required'),
  body('text').trim().notEmpty().withMessage('Comment text is required')
];

export const getCommentsValidation = [
  param('issueId').isMongoId().withMessage('Valid issueId is required')
];

const buildUserMap = async (userIds) => {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return new Map();
  }
  const uniqueIds = Array.from(new Set(userIds.map((id) => id.toString())));
  const users = await User.find({ _id: { $in: uniqueIds } })
    .select('name profileImage')
    .lean();
  return new Map(users.map((u) => [u._id.toString(), u]));
};

export const createComment = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ ok: false, errors: errors.array() });
  }

  try {
    const { issueId, text } = req.body;
    const issue = await Issue.findById(issueId).select('_id title createdBy commentCount').populate('createdBy', '_id name email');
    if (!issue) {
      return res.status(404).json({ ok: false, message: 'Issue not found' });
    }

    const trimmed = text.trim();
    const comment = await Comment.create({
      issueId: issue._id,
      userId: req.user._id,
      text: trimmed
    });

    // Optional commentCount increment only if field exists.
    if (typeof issue.commentCount !== 'undefined') {
      issue.commentCount = (issue.commentCount || 0) + 1; // eslint-disable-line no-param-reassign
      await issue.save();
    }

    const user = req.user; // Already loaded by auth middleware
    const savedComment = {
      _id: comment._id,
      text: comment.text,
      createdAt: comment.createdAt,
      user: {
        _id: user._id,
        name: user.name,
        avatar: user.profileImage || ''
      }
    };

    // Socket.io emit
        const duplicateWindowStart = new Date(Date.now() - 2000);

        const recentDuplicate = await Comment.findOne({
          issueId: issue._id,
          userId: req.user._id,
          text: trimmed,
          createdAt: { $gte: duplicateWindowStart }
        })
          .sort({ createdAt: -1 })
          .lean();

        if (recentDuplicate) {
          const user = req.user;
          const savedComment = {
            _id: recentDuplicate._id,
            text: recentDuplicate.text,
            createdAt: recentDuplicate.createdAt,
            user: {
              _id: user._id,
              name: user.name,
              avatar: user.profileImage || ''
            }
          };

          return res.status(200).json({ ok: true, comment: savedComment });
        }
    const io = req.app?.get?.('io');
    if (io) {
      io.emit('issue:commentAdded', {
        issueId: issue._id.toString(),
        issue: {
          _id: issue._id.toString(),
          title: issue.title,
          createdBy: issue.createdBy
        },
        comment: savedComment
      });
    }

    // Award points for commenting
    try {
      await recordActionAndPoints(ACTION_TYPES.COMMENT, { userId: req.user._id });
    } catch (gamificationError) {
      console.warn('Gamification comment points failed:', gamificationError);
    }

    return res.status(201).json({ ok: true, comment: savedComment });
  } catch (error) {
    return res.status(500).json({ ok: false, message: 'Failed to create comment' });
  }
};

export const getComments = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ ok: false, errors: errors.array() });
  }

  try {
    const { issueId } = req.params;
    const objectId = new mongoose.Types.ObjectId(issueId);
    const raw = await Comment.find({ issueId: objectId })
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();

    const userIds = raw.map((c) => c.userId).filter(Boolean);
    const userMap = await buildUserMap(userIds);

    const comments = raw.map((c) => {
      const userDoc = c.userId ? userMap.get(c.userId.toString()) : null;
      return {
        _id: c._id,
        text: c.text,
        createdAt: c.createdAt,
        user: userDoc
          ? { _id: c.userId, name: userDoc.name, avatar: userDoc.profileImage || '' }
          : { _id: c.userId, name: 'Unknown', avatar: '' }
      };
    });

    return res.json({ ok: true, comments });
  } catch (error) {
    return res.status(500).json({ ok: false, message: 'Failed to load comments' });
  }
};

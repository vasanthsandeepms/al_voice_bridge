import { createUser, listUsers, UserInputError } from '../services/users.service.js';

export const listUsersController = async (req, res) => {
  try {
    res.json({ status: true, users: await listUsers() });
  } catch (err) {
    console.error('[Admin] List users failed:', err);
    res.status(500).json({ status: false, error: 'Failed to load users' });
  }
};

export const createUserController = async (req, res) => {
  try {
    const user = await createUser(req.body?.email, req.body?.password);
    res.status(201).json({ status: true, user });
  } catch (err) {
    if (err instanceof UserInputError) {
      return res.status(400).json({ status: false, error: err.message });
    }
    console.error('[Admin] Create user failed:', err);
    res.status(500).json({ status: false, error: 'Failed to create user' });
  }
};

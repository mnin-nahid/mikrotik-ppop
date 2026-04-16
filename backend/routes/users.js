const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { getConnection } = require('../config/mikrotik');
const bcrypt = require('bcryptjs');

// Create PPPoE User
router.post('/create', async (req, res) => {
  try {
    const { username, password, profileLimit, limitUpTime } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      username,
      password: hashedPassword,
      profileLimit,
      limitUpTime,
      expiresAt: new Date(Date.now() + (limitUpTime * 24 * 60 * 60 * 1000))
    });

    await user.save();

    await syncUserToMikrotik(user, password);

    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// Get all users
router.get('/', async (req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Edit user
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { password, profileLimit, limitUpTime, isActive } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    if (password) {
      user.password = await bcrypt.hash(password, 10);
    }

    if (profileLimit !== undefined) user.profileLimit = profileLimit;
    if (limitUpTime !== undefined) user.limitUpTime = limitUpTime;
    if (isActive !== undefined) user.isActive = isActive;

    if (isActive !== undefined && isActive) {
      user.expiresAt = new Date(
        Date.now() + (user.limitUpTime * 24 * 60 * 60 * 1000)
      );
    }

    await user.save();

    await syncUserToMikrotik(user, password || null);

    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// Delete user
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const connection = getConnection();
    if (connection) {
      try {
        await connection.write('/ppp/secret/remove', [
          '=name=' + user.username
        ]);
      } catch (e) {
        // ignore if not exists
      }
    }

    await User.findByIdAndDelete(id);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Auto-disable expired users
router.post('/check-expired', async (req, res) => {
  try {
    const expiredUsers = await User.find({
      expiresAt: { $lt: new Date() },
      isActive: true
    });

    const connection = getConnection();

    for (const user of expiredUsers) {
      user.isActive = false;
      await user.save();

      if (connection) {
        await connection.write('/ppp/secret/set', [
          '=name=' + user.username,
          '=disabled=yes'
        ]);
      }
    }

    res.json({ success: true, disabledCount: expiredUsers.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync function
const syncUserToMikrotik = async (user, plainPassword) => {
  const connection = getConnection();
  if (!connection) return;

  try {
    // Remove existing user
    try {
      await connection.write('/ppp/secret/remove', [
        '=name=' + user.username
      ]);
    } catch (e) {}

    const profile =
      user.profileLimit > 0
        ? `profile-${user.profileLimit}`
        : 'default';

    const params = [
      '=name=' + user.username,
      '=profile=' + profile,
      '=disabled=' + (!user.isActive ? 'yes' : 'no'),
      '=limit-uptime=' + (user.limitUpTime * 24 * 60 * 60)
    ];

    if (plainPassword) {
      params.push('=password=' + plainPassword);
    }

    await connection.write('/ppp/secret/add', params);

    user.isMikrotikSynced = true;
    await user.save();
  } catch (error) {
    console.error('Mikrotik sync failed:', error);
    user.isMikrotikSynced = false;
    await user.save();
  }
};

module.exports = router;
function currentUser(req, res) {
  res.json({ data: { uid: req.user.uid, email: req.user.email || null } });
}

export { currentUser };

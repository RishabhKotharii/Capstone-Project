import { createSlice } from '@reduxjs/toolkit';
const slice = createSlice({
  name: 'auth',
  initialState: {
    token: localStorage.getItem('careerforge-token'),
    user: JSON.parse(localStorage.getItem('careerforge-user') || 'null'),
  },
  reducers: {
    signedIn(s, a) {
      s.token = a.payload.token;
      s.user = a.payload.user;
      localStorage.setItem('careerforge-token', s.token);
      localStorage.setItem('careerforge-user', JSON.stringify(s.user));
    },
    signedOut(s) {
      s.token = null;
      s.user = null;
      localStorage.removeItem('careerforge-token');
      localStorage.removeItem('careerforge-user');
      localStorage.removeItem('careerforge-target');
    },
  },
});
export const { signedIn, signedOut } = slice.actions;
export default slice.reducer;

import { createSlice } from '@reduxjs/toolkit'

export const userSlice = createSlice({
  name: 'user',
  initialState: {
    userData: null,
    accessToken: null,
    authLoading: true,
  },
  reducers: {
    setUserData: (state, action) => {
      state.userData = action.payload;
    },
    setAccessToken: (state, action) => {
      state.accessToken = action.payload;
    },
    setCredentials: (state, action) => {
      state.userData = action.payload.userData;
      state.accessToken = action.payload.accessToken;
      state.authLoading = false;
    },
    setAuthLoading: (state, action) => {
      state.authLoading = action.payload;
    },
    clearAuth: (state) => {
      state.userData = null;
      state.accessToken = null;
      state.authLoading = false;
    },
  },
})

export const {
  setUserData,
  setAccessToken,
  setCredentials,
  setAuthLoading,
  clearAuth,
} = userSlice.actions

export default userSlice.reducer
import { configureStore } from '@reduxjs/toolkit'
import { pasteSlice } from './redux/pasteSlice'
import aiReducer from './redux/aiSlice'

export const store = configureStore({
  reducer: {
    paste : pasteSlice.reducer,
    ai: aiReducer
  }
})

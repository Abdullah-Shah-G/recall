import { createSlice } from '@reduxjs/toolkit'
import toast from 'react-hot-toast'
import { demoNotesMissing } from '../demo/demoNotes'

// Define the initial state
const initialState = {
  pastes: (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("pastes"))
      return Array.isArray(saved) ? saved : []
    } catch (error) {
      console.error("Error parsing pastes:", error)
      return []
    }
  })()
}

export const pasteSlice = createSlice({
  name: 'pastes',
  initialState,
  reducers: {
    addToPastes: (state, action) => {
      const paste = action.payload
      state.pastes.push(paste)
      localStorage.setItem("pastes", JSON.stringify(state.pastes))
      toast.success("Note saved")
    },
    updateToPastes: (state, action) => {
      const paste = action.payload
      const index = state.pastes.findIndex((item)=>item._id === paste._id)
      if(index>=0){
        state.pastes[index] = paste
        localStorage.setItem("pastes", JSON.stringify(state.pastes))
        toast.success("Note updated")
      }
    },
    resetAllPastes: (state) => {
      state.pastes = []
      localStorage.removeItem("pastes")
    },
    removeFromPastes: (state, action) =>{
        const pasteId = action.payload
        const index = state.pastes.findIndex((item)=>item._id === pasteId)
        if(index>=0){
            state.pastes.splice(index, 1)
            localStorage.setItem("pastes", JSON.stringify(state.pastes))
            toast.success("Note deleted")
        }
    },
    loadDemoNotes: (state, action) => {
      const missing = demoNotesMissing(state.pastes)
      if (missing.length === 0) {
        return
      }
      state.pastes.push(...missing)
      localStorage.setItem("pastes", JSON.stringify(state.pastes))
      // The demo link seeds before the first render, when a toast would flash
      // and disappear; a click on "Load demo notes" gets the confirmation.
      if (action.payload?.silent !== true) {
        toast.success(missing.length === 1 ? "Demo note added" : `${missing.length} demo notes added`)
      }
    },
  }
})

// Export action creators
export const { addToPastes, updateToPastes, resetAllPastes, removeFromPastes, loadDemoNotes } = pasteSlice.actions

export default pasteSlice.reducer

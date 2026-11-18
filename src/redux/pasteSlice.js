import { createSlice } from '@reduxjs/toolkit'
import toast from 'react-hot-toast'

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
      toast.success("Paste saved")
    },
    updateToPastes: (state, action) => {
      const paste = action.payload
      const index = state.pastes.findIndex((item)=>item._id === paste._id)
      if(index>=0){
        state.pastes[index] = paste
        localStorage.setItem("pastes", JSON.stringify(state.pastes))
        toast.success("Paste updated")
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
            toast.success("Paste deleted")
        }
    },
  }
})

// Export action creators
export const { addToPastes, updateToPastes, resetAllPastes, removeFromPastes } = pasteSlice.actions

export default pasteSlice.reducer

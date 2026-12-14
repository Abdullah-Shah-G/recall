import { createSlice } from "@reduxjs/toolkit";
import toast from "react-hot-toast";
import {
  DEFAULT_AI_SETTINGS,
  readAiSettings,
  writeAiSettings,
} from "../ai/config";

export const aiSlice = createSlice({
  name: "ai",
  initialState: readAiSettings(),
  reducers: {
    updateAiSettings: (state, action) => {
      state.apiKey = (action.payload.apiKey ?? "").trim();
      state.baseUrl =
        (action.payload.baseUrl ?? "").trim() || DEFAULT_AI_SETTINGS.baseUrl;
      state.model =
        (action.payload.model ?? "").trim() || DEFAULT_AI_SETTINGS.model;
      state.fallbackModel = (action.payload.fallbackModel ?? "").trim();

      writeAiSettings({
        apiKey: state.apiKey,
        baseUrl: state.baseUrl,
        model: state.model,
        fallbackModel: state.fallbackModel,
      });
      toast.success("AI settings saved");
    },
    clearAiKey: (state) => {
      state.apiKey = "";
      writeAiSettings({
        apiKey: "",
        baseUrl: state.baseUrl,
        model: state.model,
        fallbackModel: state.fallbackModel,
      });
      toast.success("API key removed");
    },
  },
});

export const { updateAiSettings, clearAiKey } = aiSlice.actions;

export default aiSlice.reducer;

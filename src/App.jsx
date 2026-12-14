import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import Ask from "./components/Ask";
import Home from "./components/Home";
import Layout from "./components/Layout";
import Paste from "./components/Paste";
import Settings from "./components/Settings";
import ViewPaste from "./components/ViewPaste";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: "pastes", element: <Paste /> },
      { path: "pastes/:id", element: <ViewPaste /> },
      { path: "ask", element: <Ask /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;

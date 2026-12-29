import { RouterProvider } from "react-router";
import { router } from "./routes";

// AppProvider lives inside the router (routes.tsx RootShell) so it can use router hooks.
export default function App() {
  return <RouterProvider router={router} />;
}

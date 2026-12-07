// Route group (auth): the login / sign-up page at "/". No server-side session check here, so the
// page stays static (prerendered at build time, served instantly); AuthProvider asks the backend
// from the browser whether someone is already signed in.
import { AuthProvider } from "@/lib/auth";

export default function AuthLayout({ children }) {
  return <AuthProvider>{children}</AuthProvider>;
}

// =====================================================================
// pages/AdminLogin.tsx
// Halaman Login Admin (/admin/login).
// =====================================================================
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button, Input, PublicNavbar } from "../components";
import { getAuthToken } from "../services/api";
import { loginAdmin } from "../services/authService";

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const from =
    (location.state as { from?: string } | null)?.from || "/admin";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (getAuthToken()) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!username.trim() || !password) {
      setErrorMsg("Username dan password wajib diisi.");
      return;
    }

    setIsLoading(true);
    try {
      await loginAdmin(username, password);
      navigate(from, { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Login gagal. Periksa username dan password Anda.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="public-layout">
      <PublicNavbar />

      <main className="container auth-container">
        <section className="auth-window" aria-label="Form Login Admin">
          <div className="item-window-bar">
            <span className="window-dots-sm" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="window-title">ADMIN LOGIN · TOWER 2 ITS</span>
          </div>

          <div className="auth-body">
            <h1>Masuk Admin</h1>
            <p className="muted-text">
              Halaman ini khusus petugas pengelola barang temuan Tower 2 ITS.
            </p>

            {errorMsg && (
              <div className="state-box error auth-alert" role="alert">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="auth-form">
              <Input
                label="Username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username admin"
                autoComplete="username"
                required
              />

              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                autoComplete="current-password"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
              >
                Masuk ke Dashboard
              </Button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}

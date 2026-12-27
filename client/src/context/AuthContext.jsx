
import { createContext, useContext, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem("krikbuzz_user")) || null;
        } catch {
            return null;
        }
    });

    const [loading, setLoading] = useState(false);

    const saveSession = (data) => {
        localStorage.setItem("krikbuzz_token", data.token);
        localStorage.setItem("krikbuzz_user", JSON.stringify(data.user));
        setUser(data.user);
    };

    const signup = async (name, email, password) => {
        setLoading(true);

        try {
            const response = await api.post("/api/auth/signup", {
                name,
                email,
                password
            });

            saveSession(response.data);
            return response.data;

        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password) => {
        setLoading(true);

        try {
            const response = await api.post("/api/auth/login", {
                email,
                password
            });

            saveSession(response.data);
            return response.data;

        } finally {
            setLoading(false);
        }
    };

    const logout = () => {
        localStorage.removeItem("krikbuzz_token");
        localStorage.removeItem("krikbuzz_user");
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                signup,
                login,
                logout
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}

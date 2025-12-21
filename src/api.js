const API_BASE = import.meta.env.VITE_API_BASE || "https://bookmyshow-backend-p597.onrender.com/api";
// Local fallback for development:
// const API_BASE = "http://localhost:8080/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    const text = await response.text();
    if (text) {
      try {
        const data = JSON.parse(text);
        message = data.message || data.error || message;
      } catch (error) {
        message = text;
      }
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export const api = {
  signup: (payload) => request("/auth/signup", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  listMovies: () => request("/movies"),
  createMovie: (payload) => request("/movies", { method: "POST", body: JSON.stringify(payload) }),
  listShows: (movieId) => {
    const query = movieId ? `?movieId=${encodeURIComponent(movieId)}` : "";
    return request(`/shows${query}`);
  },
  createShow: (payload) => request("/shows", { method: "POST", body: JSON.stringify(payload) }),
  listBookings: (userId) => {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    return request(`/bookings${query}`);
  },
  createBooking: (payload) => request("/bookings", { method: "POST", body: JSON.stringify(payload) }),
};

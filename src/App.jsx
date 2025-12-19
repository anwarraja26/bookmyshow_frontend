import { useEffect, useMemo, useState } from "react";
import { api } from "./api";

const seatPrice = 200;
const fallbackPoster = "https://images.unsplash.com/photo-1524985069026-dd778a71c7b4?auto=format&fit=crop&w=600&q=80";

const roles = [
  { label: "Administrator", value: "ADMIN" },
  { label: "Movie Lover", value: "USER" },
];

const groupSeatsByRow = (seatLayout = []) => {
  const rows = new Map();
  seatLayout.forEach((rawSeat) => {
    const code = rawSeat ? rawSeat.trim().toUpperCase() : "";
    if (!code) {
      return;
    }
    const match = code.match(/^([A-Z]+)(\d{1,3})$/);
    const row = match ? match[1] : code.charAt(0);
    const number = match ? parseInt(match[2], 10) : 0;
    if (!rows.has(row)) {
      rows.set(row, []);
    }
    rows.get(row).push({ code, number });
  });
  return Array.from(rows.entries())
    .map(([row, seatData]) => ({
      row,
      seats: seatData.sort((a, b) => a.number - b.number).map((item) => item.code),
    }))
    .sort((a, b) => a.row.localeCompare(b.row));
};

const compareSeats = (left, right) => {
  const parse = (seat) => {
    const match = seat.match(/^([A-Z]+)(\d{1,3})$/);
    if (!match) {
      return { row: seat, number: 0 };
    }
    return { row: match[1], number: parseInt(match[2], 10) };
  };
  const a = parse(left);
  const b = parse(right);
  if (a.row === b.row) {
    return a.number - b.number;
  }
  return a.row.localeCompare(b.row);
};

function App() {
  const [user, setUser] = useState(null);
  const [movies, setMovies] = useState([]);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedMovieId, setSelectedMovieId] = useState("");
  const [movieForm, setMovieForm] = useState({ title: "", duration: "", posterUrl: "" });
  const [showForm, setShowForm] = useState({ showTime: "", capacity: "" });
  const [bookingForm, setBookingForm] = useState({ paymentMode: "" });
  const [authMode, setAuthMode] = useState("login");
  const [loginForm, setLoginForm] = useState({ userId: "", password: "" });
  const [signupForm, setSignupForm] = useState({
    userId: "",
    name: "",
    password: "",
    confirmPassword: "",
    role: roles[1].value,
  });
  const [statusMessage, setStatusMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [uiStep, setUiStep] = useState("browse");
  const [activeShowId, setActiveShowId] = useState("");
  const [selectedSeats, setSelectedSeats] = useState([]);

  useEffect(() => {
    if (!user) {
      return;
    }
    const loadAll = async () => {
      try {
        await Promise.all([loadMovies(), loadShows(), loadBookings(user)]);
      } catch (error) {
        setStatusMessage(error.message);
      }
    };
    loadAll();
    setBookingForm({ paymentMode: "" });
    setUiStep("browse");
    setActiveShowId("");
    setSelectedSeats([]);
    setSearchTerm("");
  }, [user]);

  useEffect(() => {
    if (!movies.length) {
      setSelectedMovieId("");
      return;
    }
    if (!selectedMovieId || !movies.some((movie) => movie.id === selectedMovieId)) {
      setSelectedMovieId(movies[0].id);
    }
  }, [movies, selectedMovieId]);

  useEffect(() => {
    setSelectedSeats([]);
    setBookingForm((form) => ({ ...form, paymentMode: "" }));
  }, [activeShowId]);

  const showsByMovie = useMemo(() => {
    return shows.reduce((accumulator, show) => {
      const key = show.movieId;
      if (!accumulator[key]) {
        accumulator[key] = [];
      }
      accumulator[key].push(show);
      return accumulator;
    }, {});
  }, [shows]);

  const filteredMovies = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) {
      return movies;
    }
    return movies.filter((movie) => movie.title.toLowerCase().includes(term));
  }, [movies, searchTerm]);

  const activeShow = useMemo(
    () => shows.find((show) => show.id === activeShowId) || null,
    [shows, activeShowId]
  );

  const activeMovie = useMemo(() => {
    if (!activeShow) {
      return null;
    }
    return movies.find((movie) => movie.id === activeShow.movieId) || null;
  }, [movies, activeShow]);

  const selectedMovie = useMemo(
    () => movies.find((movie) => movie.id === selectedMovieId) || null,
    [movies, selectedMovieId]
  );

  const adminMetrics = useMemo(() => {
    if (user?.role !== "ADMIN") {
      return null;
    }
    const totalMovies = movies.length;
    const totalShows = shows.length;
    const totalsByMovie = new Map();
    let reservedSeats = 0;
    let totalCapacity = 0;
    shows.forEach((show) => {
      const capacity = Number(show.capacity) || 0;
      const available = Number(show.availableSeats) || 0;
      const reserver = Array.isArray(show.reservedSeats)
        ? show.reservedSeats.length
        : Math.max(capacity - available, 0);
      reservedSeats += reserver;
      totalCapacity += capacity;
      const tally = totalsByMovie.get(show.movieId) || 0;
      totalsByMovie.set(show.movieId, tally + reserver);
    });
    const popularEntry = Array.from(totalsByMovie.entries())
      .sort((a, b) => b[1] - a[1])
      .find(([movieId]) => movies.some((movie) => movie.id === movieId)) || null;
    const popularMovieTitle = popularEntry
      ? movies.find((movie) => movie.id === popularEntry[0])?.title || ""
      : "";
    const occupancy = totalCapacity > 0 ? Math.round((reservedSeats / totalCapacity) * 100) : 0;
    return {
      totalMovies,
      totalShows,
      reservedSeats,
      availableSeats: shows.reduce((sum, show) => sum + (Number(show.availableSeats) || 0), 0),
      occupancy,
      popularMovieTitle,
    };
  }, [user, movies, shows]);

  const userHighlights = useMemo(() => {
    if (!user || user.role === "ADMIN") {
      return null;
    }
    const totalTickets = bookings.reduce((sum, booking) => sum + (Number(booking.seatsBooked) || 0), 0);
    const sorted = bookings
      .map((booking) => {
        const timestamp = Date.parse(booking.createdAt || "");
        return { booking, timestamp: Number.isNaN(timestamp) ? 0 : timestamp };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
    const latest = sorted.length ? sorted[0].booking : null;
    const favoriteMovie = bookings
      .reduce((accumulator, booking) => {
        const key = booking.movieTitle || "";
        if (!key) {
          return accumulator;
        }
        const total = accumulator.get(key) || 0;
        accumulator.set(key, total + (booking.seatsBooked || 0));
        return accumulator;
      }, new Map());
    const topMovie = Array.from(favoriteMovie.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    return {
      totalTickets,
      latest,
      favoriteTitle: topMovie ? topMovie[0] : "",
    };
  }, [user, bookings]);

  const loadMovies = async () => {
    const data = await api.listMovies();
    setMovies(data);
    return data;
  };

  const loadShows = async () => {
    const data = await api.listShows();
    setShows(data);
    return data;
  };

  const loadBookings = async (currentUser = user) => {
    if (!currentUser) {
      return [];
    }
    const data = await api.listBookings(currentUser.role === "USER" ? currentUser.userId : undefined);
    setBookings(data);
    return data;
  };

  const handleMovieSubmit = async (event) => {
    event.preventDefault();
    const title = movieForm.title.trim();
    const duration = Number(movieForm.duration);
    const posterUrl = movieForm.posterUrl.trim();
    if (!title || Number.isNaN(duration) || duration <= 0) {
      setStatusMessage("Enter a valid movie title and duration.");
      return;
    }
    if (!posterUrl || !posterUrl.toLowerCase().startsWith("http")) {
      setStatusMessage("Provide a valid poster image URL (http or https).");
      return;
    }
    try {
      const created = await api.createMovie({ title, duration, posterUrl });
      setMovieForm({ title: "", duration: "", posterUrl: "" });
      setStatusMessage("Movie added.");
      const data = await loadMovies();
      if (created?.id) {
        setSelectedMovieId(created.id);
      } else if (Array.isArray(data) && data.length) {
        setSelectedMovieId(data[data.length - 1].id);
      }
    } catch (error) {
      setStatusMessage(error.message);
    }
  };

  const handleShowSubmit = async (event) => {
    event.preventDefault();
    if (!selectedMovieId) {
      setStatusMessage("Select a movie first.");
      return;
    }
    const showTime = showForm.showTime.trim();
    const capacity = Number(showForm.capacity);
    if (!showTime || Number.isNaN(capacity) || capacity <= 0) {
      setStatusMessage("Enter a valid show time and seat count.");
      return;
    }
    try {
      await api.createShow({ movieId: selectedMovieId, showTime, availableSeats: capacity });
      setShowForm({ showTime: "", capacity: "" });
      setStatusMessage("Show added.");
      await loadShows();
    } catch (error) {
      setStatusMessage(error.message);
    }
  };

  const handleStartBooking = (showId) => {
    setActiveShowId(showId);
    setSelectedSeats([]);
    setUiStep("seats");
    setStatusMessage("");
  };

  const handleSeatToggle = (seatCode) => {
    if (!activeShow) {
      return;
    }
    const code = seatCode.toUpperCase();
    const layoutSet = new Set((activeShow.seatLayout || []).map((seat) => (seat || "").toUpperCase()));
    const reservedSet = new Set((activeShow.reservedSeats || []).map((seat) => (seat || "").toUpperCase()));
    if (!layoutSet.has(code) || reservedSet.has(code)) {
      return;
    }
    setSelectedSeats((current) => {
      if (current.includes(code)) {
        return current.filter((seat) => seat !== code);
      }
      const updated = [...current, code];
      return updated.sort(compareSeats);
    });
  };

  const handleBackToBrowse = () => {
    setUiStep("browse");
    setActiveShowId("");
    setSelectedSeats([]);
    setStatusMessage("");
  };

  const handleBackToSeats = () => {
    setUiStep("seats");
    setStatusMessage("");
  };

  const handleProceedToCheckout = () => {
    if (!selectedSeats.length) {
      setStatusMessage("Select at least one seat before continuing.");
      return;
    }
    setUiStep("checkout");
    setStatusMessage("");
  };

  const handleBookingSubmit = async (event) => {
    event.preventDefault();
    if (!activeShowId) {
      setStatusMessage("Select a show to continue.");
      return;
    }
    if (!selectedSeats.length) {
      setStatusMessage("Choose your seats before confirming the booking.");
      return;
    }
    const paymentMode = bookingForm.paymentMode.trim();
    if (!paymentMode) {
      setStatusMessage("Enter a payment mode.");
      return;
    }
    try {
      await api.createBooking({
        userId: user.userId,
        userName: user.name,
        showId: activeShowId,
        seats: selectedSeats,
        paymentMode,
      });
      setStatusMessage("Booking confirmed.");
      setBookingForm({ paymentMode: "" });
      setSelectedSeats([]);
      setUiStep("browse");
      setActiveShowId("");
      await loadShows();
      await loadBookings();
    } catch (error) {
      setStatusMessage(error.message);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    const userId = loginForm.userId.trim();
    const password = loginForm.password;
    if (!userId || !password) {
      setStatusMessage("Enter your user id and password to continue.");
      return;
    }
    try {
      const profile = await api.login({ userId, password });
      setUser(profile);
      setStatusMessage(`Welcome back, ${profile.name}!`);
      setLoginForm({ userId: "", password: "" });
    } catch (error) {
      setStatusMessage(error.message);
    }
  };

  const handleSignup = async (event) => {
    event.preventDefault();
    const userId = signupForm.userId.trim();
    const name = signupForm.name.trim();
    const password = signupForm.password;
    const confirmPassword = signupForm.confirmPassword;
    const role = signupForm.role;
    if (!userId || !name || !password) {
      setStatusMessage("Complete all sign up fields.");
      return;
    }
    if (password !== confirmPassword) {
      setStatusMessage("Passwords do not match.");
      return;
    }
    try {
      const profile = await api.signup({ userId, name, password, role });
      setUser(profile);
      setStatusMessage(`Account created for ${profile.name}. You are now signed in.`);
      setSignupForm({ userId: "", name: "", password: "", confirmPassword: "", role: roles[1].value });
      setAuthMode("login");
    } catch (error) {
      setStatusMessage(error.message);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setMovies([]);
    setShows([]);
    setBookings([]);
    setSelectedMovieId("");
    setMovieForm({ title: "", duration: "", posterUrl: "" });
    setShowForm({ showTime: "", capacity: "" });
    setBookingForm({ paymentMode: "" });
    setLoginForm({ userId: "", password: "" });
    setSignupForm({ userId: "", name: "", password: "", confirmPassword: "", role: roles[1].value });
    setAuthMode("login");
    setSearchTerm("");
    setActiveShowId("");
    setSelectedSeats([]);
    setStatusMessage("You have been signed out.");
  };

  const renderInsightStrip = () => {
    if (!user) {
      return null;
    }
    if (user.role === "ADMIN" && adminMetrics) {
      return (
        <section className="insight-strip" aria-label="Operational summary">
          <div className="insight-card insight-card--accent">
            <span className="insight-card__label">Catalogue</span>
            <strong className="insight-card__value">{adminMetrics.totalMovies}</strong>
            <span className="insight-card__hint">Active movies</span>
          </div>
          <div className="insight-card">
            <span className="insight-card__label">Shows live</span>
            <strong className="insight-card__value">{adminMetrics.totalShows}</strong>
            <span className="insight-card__hint">{adminMetrics.availableSeats} seats open</span>
          </div>
          <div className="insight-card">
            <span className="insight-card__label">Occupancy</span>
            <div className="insight-card__value insight-card__value--inline">
              <strong>{adminMetrics.occupancy}%</strong>
              <span className="insight-card__badge">{adminMetrics.reservedSeats} seats sold</span>
            </div>
          </div>
          <div className="insight-card insight-card--highlight">
            <span className="insight-card__label">Top performer</span>
            <strong className="insight-card__value">
              {adminMetrics.popularMovieTitle || "Collect more bookings"}
            </strong>
            <span className="insight-card__hint">Based on reserved seats</span>
          </div>
        </section>
      );
    }

    if (user.role !== "ADMIN" && userHighlights) {
      return (
        <section className="insight-strip" aria-label="Personal summary">
          <div className="insight-card insight-card--accent">
            <span className="insight-card__label">Tickets booked</span>
            <strong className="insight-card__value">{userHighlights.totalTickets}</strong>
            <span className="insight-card__hint">Across all shows</span>
          </div>
          <div className="insight-card">
            <span className="insight-card__label">Latest booking</span>
            {userHighlights.latest ? (
              <>
                <strong className="insight-card__value">{userHighlights.latest.movieTitle}</strong>
                <span className="insight-card__hint">
                  {userHighlights.latest.showTime} · {userHighlights.latest.seatsBooked} seat(s)
                </span>
              </>
            ) : (
              <>
                <strong className="insight-card__value">No tickets yet</strong>
                <span className="insight-card__hint">Browse a movie to get started</span>
              </>
            )}
          </div>
          <div className="insight-card insight-card--highlight">
            <span className="insight-card__label">Favourite title</span>
            <strong className="insight-card__value">
              {userHighlights.favoriteTitle || "Pick your next show"}
            </strong>
            <span className="insight-card__hint">Calculated from your seat history</span>
          </div>
        </section>
      );
    }

    return null;
  };

  const renderBrowsePanel = () => {
    return (
      <section className="card card--step">
        <div className="step-header">
          <div>
            <h2>Find a movie</h2>
            <p className="section-subtitle">Browse what is playing and jump straight into booking.</p>
          </div>
        </div>
        <div className="search-bar">
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search movies, titles, genres..."
          />
        </div>
        <div className="movie-grid">
          {filteredMovies.map((movie) => {
            const poster = movie.posterUrl || fallbackPoster;
            const showsForMovie = showsByMovie[movie.id] || [];
            return (
              <div key={movie.id} className="movie-tile">
                <div className="movie-tile__media">
                  <img
                    src={poster}
                    alt={`${movie.title} poster`}
                    onError={(event) => {
                      if (event.currentTarget.src === fallbackPoster) {
                        return;
                      }
                      event.currentTarget.src = fallbackPoster;
                    }}
                  />
                </div>
                <div className="movie-tile__body">
                  <div className="movie-tile__header">
                    <h3>{movie.title}</h3>
                    <span>{movie.duration} min</span>
                  </div>
                  {showsForMovie.length ? (
                    <div className="show-chips">
                      {showsForMovie.map((show) => (
                        <div key={show.id} className="show-chip">
                          <div>
                            <span className="show-chip__time">{show.showTime}</span>
                            <small>{show.availableSeats} seats left</small>
                          </div>
                          <button type="button" onClick={() => handleStartBooking(show.id)}>
                            Book
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="show-chip show-chip--empty">No shows published yet.</div>
                  )}
                </div>
              </div>
            );
          })}
          {!filteredMovies.length && (
            <div className="movie-empty">No matches found. Try another search.</div>
          )}
        </div>
      </section>
    );
  };

  const renderSeatSelection = () => {
    if (!activeShow || !activeMovie) {
      return (
        <section className="card card--step">
          <div className="step-header">
            <div>
              <h2>Select seats</h2>
              <p className="section-subtitle">Pick a movie and showtime from the browse view to continue.</p>
            </div>
            <button type="button" className="link-button" onClick={handleBackToBrowse}>
              Back to movies
            </button>
          </div>
        </section>
      );
    }

    const seatRows = groupSeatsByRow(activeShow.seatLayout || []);
    const reservedSet = new Set((activeShow.reservedSeats || []).map((seat) => (seat || "").toUpperCase()));
    const soldOut = activeShow.availableSeats === 0;

    return (
      <section className="card card--step">
        <div className="step-header">
          <div>
            <h2>Choose seats</h2>
            <p className="section-subtitle">
              {activeMovie.title} · {activeShow.showTime}
            </p>
          </div>
          <button type="button" className="link-button" onClick={handleBackToBrowse}>
            Back to movies
          </button>
        </div>

        <div className="seat-legend">
          <div className="seat-legend__item">
            <span className="seat" />
            <span>Available</span>
          </div>
          <div className="seat-legend__item">
            <span className="seat seat--selected" />
            <span>Selected</span>
          </div>
          <div className="seat-legend__item">
            <span className="seat seat--reserved" />
            <span>Reserved</span>
          </div>
        </div>

        <div className={`seat-map${soldOut ? " seat-map--disabled" : ""}`}>
          {seatRows.map((row) => (
            <div key={row.row} className="seat-map__row">
              <span className="seat-map__label">{row.row}</span>
              <div className="seat-map__seats">
                {row.seats.map((seat) => {
                  const unavailable = reservedSet.has(seat);
                  const chosen = selectedSeats.includes(seat);
                  const seatClass = ["seat"];
                  if (unavailable) {
                    seatClass.push("seat--reserved");
                  } else if (chosen) {
                    seatClass.push("seat--selected");
                  }
                  return (
                    <button
                      type="button"
                      key={seat}
                      className={seatClass.join(" ")}
                      onClick={() => handleSeatToggle(seat)}
                      disabled={unavailable || soldOut}
                    >
                      {seat.replace(row.row, "")}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="seat-summary">
          <div>
            <strong>{selectedSeats.length || 0}</strong>
            <span>Seats selected</span>
          </div>
          <div>
            <strong>{selectedSeats.length ? `₹${selectedSeats.length * seatPrice}` : "₹0"}</strong>
            <span>Total payable</span>
          </div>
        </div>

        <div className="step-actions">
          <button type="button" className="secondary" onClick={handleBackToBrowse}>
            Cancel
          </button>
          <button type="button" onClick={handleProceedToCheckout} disabled={!selectedSeats.length}>
            Continue to payment
          </button>
        </div>
      </section>
    );
  };

  const renderCheckout = () => {
    if (!activeShow || !activeMovie) {
      return renderSeatSelection();
    }

    return (
      <section className="card card--step">
        <div className="step-header">
          <div>
            <h2>Payment</h2>
            <p className="section-subtitle">
              Review your seats and complete the booking.
            </p>
          </div>
          <button type="button" className="link-button" onClick={handleBackToSeats}>
            Back to seats
          </button>
        </div>

        <div className="checkout-summary">
          <div>
            <span className="summary-label">Movie</span>
            <strong>{activeMovie.title}</strong>
          </div>
          <div>
            <span className="summary-label">Showtime</span>
            <strong>{activeShow.showTime}</strong>
          </div>
          <div>
            <span className="summary-label">Seats</span>
            <strong>{selectedSeats.join(", ")}</strong>
          </div>
          <div>
            <span className="summary-label">Amount</span>
            <strong>₹{selectedSeats.length * seatPrice}</strong>
          </div>
        </div>

        <form className="form" onSubmit={handleBookingSubmit}>
          <label>
            Signed in as
            <input value={`${user.name} (${user.userId})`} readOnly />
          </label>
          <label>
            Payment Mode
            <input
              value={bookingForm.paymentMode}
              onChange={(event) => setBookingForm({ paymentMode: event.target.value })}
              placeholder="UPI"
            />
          </label>
          <div className="step-actions">
            <button type="button" className="secondary" onClick={handleBackToSeats}>
              Back
            </button>
            <button type="submit">Confirm Booking</button>
          </div>
        </form>
      </section>
    );
  };

  if (!user) {
    return (
      <div className="app-shell app-shell--welcome">
        <header className="app-header">
          <h1>Book My Show Portal</h1>
          <p>Sign in to manage screenings or grab your seats instantly.</p>
        </header>
        {statusMessage && <div className="status-banner">{statusMessage}</div>}
        <main className="login-card">
          <div className="auth-toggle">
            <button
              type="button"
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                setStatusMessage("");
              }}
            >
              Login
            </button>
            <button
              type="button"
              className={authMode === "signup" ? "active" : ""}
              onClick={() => {
                setAuthMode("signup");
                setStatusMessage("");
              }}
            >
              Sign Up
            </button>
          </div>
          {authMode === "login" ? (
            <form className="form login-form" onSubmit={handleLogin}>
              <h2>Welcome back</h2>
              <p className="form-subtitle">Enter your credentials to continue.</p>
              <div className="login-grid">
                <label>
                  User ID
                  <input
                    value={loginForm.userId}
                    onChange={(event) => setLoginForm({ ...loginForm, userId: event.target.value })}
                    placeholder="moviefan01"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={loginForm.password}
                    onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })}
                    placeholder="********"
                  />
                </label>
              </div>
              <button type="submit" className="login-button">
                Sign In
              </button>
            </form>
          ) : (
            <form className="form login-form" onSubmit={handleSignup}>
              <h2>Create account</h2>
              <p className="form-subtitle">Register as an administrator or movie lover.</p>
              <div className="login-grid">
                <label>
                  User ID
                  <input
                    value={signupForm.userId}
                    onChange={(event) => setSignupForm({ ...signupForm, userId: event.target.value })}
                    placeholder="moviefan01"
                  />
                </label>
                <label>
                  Name
                  <input
                    value={signupForm.name}
                    onChange={(event) => setSignupForm({ ...signupForm, name: event.target.value })}
                    placeholder="Ava Sharma"
                  />
                </label>
              </div>
              <div className="login-grid">
                <label>
                  Password
                  <input
                    type="password"
                    value={signupForm.password}
                    onChange={(event) => setSignupForm({ ...signupForm, password: event.target.value })}
                    placeholder="Create a password"
                  />
                </label>
                <label>
                  Confirm Password
                  <input
                    type="password"
                    value={signupForm.confirmPassword}
                    onChange={(event) => setSignupForm({ ...signupForm, confirmPassword: event.target.value })}
                    placeholder="Re-enter password"
                  />
                </label>
              </div>
              <div className="role-switch">
                {roles.map((role) => (
                  <label key={role.value} className={signupForm.role === role.value ? "active" : ""}>
                    <input
                      type="radio"
                      name="signup-role"
                      value={role.value}
                      checked={signupForm.role === role.value}
                      onChange={(event) => setSignupForm({ ...signupForm, role: event.target.value })}
                    />
                    <span>{role.label}</span>
                  </label>
                ))}
              </div>
              <button type="submit" className="login-button">
                Create Account
              </button>
            </form>
          )}
        </main>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const managerShows = selectedMovieId ? (showsByMovie[selectedMovieId] || []) : [];

  return (
    <div className="app-shell">
      <header className="app-header app-header--auth">
        <div>
          <h1>Book My Show Portal</h1>
          <p>Your personal control room for screenings and tickets.</p>
        </div>
        <div className="user-panel">
          <div className="user-pill">
            <span className="user-name">{user.name}</span>
            <span className="user-role">{isAdmin ? "Administrator" : "Movie Lover"}</span>
          </div>
          <button type="button" className="logout-button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {statusMessage && <div className="status-banner">{statusMessage}</div>}

      <main className={`grid ${isAdmin ? "grid--three" : "grid--two"}`}>
        {renderInsightStrip()}
        {isAdmin && (
          <section className="card card--manager">
            <div className="manager-header">
              <h2>Manage Movies</h2>
              <p className="section-subtitle">Launch new titles and keep the lineup fresh.</p>
            </div>
            <form className="form" onSubmit={handleMovieSubmit}>
              <label>
                Title
                <input
                  value={movieForm.title}
                  onChange={(event) => setMovieForm({ ...movieForm, title: event.target.value })}
                  placeholder="Example: Interstellar"
                />
              </label>
              <label>
                Duration (minutes)
                <input
                  type="number"
                  value={movieForm.duration}
                  onChange={(event) => setMovieForm({ ...movieForm, duration: event.target.value })}
                  placeholder="169"
                  min="1"
                />
              </label>
              <label>
                Poster URL
                <input
                  value={movieForm.posterUrl}
                  onChange={(event) => setMovieForm({ ...movieForm, posterUrl: event.target.value })}
                  placeholder="https://.../poster.jpg"
                />
              </label>
              <button type="submit">Save Movie</button>
            </form>

            {movies.length ? (
              <>
                <div className="movie-selector">
                  <label>
                    Manage showtimes for
                    <select value={selectedMovieId} onChange={(event) => setSelectedMovieId(event.target.value)}>
                      {movies.map((movie) => (
                        <option key={movie.id} value={movie.id}>
                          {movie.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <h3>Shows for {selectedMovie ? selectedMovie.title : "..."}</h3>
                <div className="manager-shows">
                  {managerShows.length ? (
                    managerShows.map((show) => (
                      <div key={show.id} className="manager-show">
                        <div>
                          <strong>{show.showTime}</strong>
                          <span>{show.availableSeats} seats left</span>
                        </div>
                        <button type="button" onClick={() => handleStartBooking(show.id)}>
                          Book
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="manager-show manager-show--empty">No shows yet.</div>
                  )}
                </div>
                <form className="form" onSubmit={handleShowSubmit}>
                  <label>
                    Show Time
                    <input
                      value={showForm.showTime}
                      onChange={(event) => setShowForm({ ...showForm, showTime: event.target.value })}
                      placeholder="2025-04-15 19:30"
                    />
                  </label>
                  <label>
                    Total Seats
                    <input
                      type="number"
                      value={showForm.capacity}
                      onChange={(event) => setShowForm({ ...showForm, capacity: event.target.value })}
                      placeholder="50"
                      min="1"
                    />
                  </label>
                  <button type="submit" disabled={!selectedMovieId}>
                    Save Show
                  </button>
                </form>
              </>
            ) : (
              <div className="manager-show manager-show--empty">
                Add a movie to start scheduling showtimes.
              </div>
            )}
          </section>
        )}

        {uiStep === "browse" && renderBrowsePanel()}
        {uiStep === "seats" && renderSeatSelection()}
        {uiStep === "checkout" && renderCheckout()}

        <section className="card card--side">
          <h2>{isAdmin ? "Recent bookings" : "Your bookings"}</h2>
          <p className="section-subtitle">
            Stay on top of confirmations and revisit your seat choices.
          </p>
          <ul className="list">
            {bookings.slice(0, 6).map((booking) => (
              <li key={booking.id}>
                <div>
                  <strong>{booking.user.name}</strong> booked {booking.seatsBooked} seat(s)
                </div>
                <small>
                  {booking.movieTitle} · {booking.showTime} · {booking.payment.paymentMode} · ₹{booking.totalPrice}
                </small>
                {booking.seats && booking.seats.length ? (
                  <small>Seats: {booking.seats.join(", ")}</small>
                ) : null}
              </li>
            ))}
            {!bookings.length && <li>No bookings yet.</li>}
          </ul>
        </section>
      </main>
    </div>
  );
}

export default App;

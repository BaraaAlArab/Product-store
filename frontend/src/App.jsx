import {Box, Flex, Spinner} from "@chakra-ui/react";
import {Route, Routes} from "react-router-dom";
import {lazy, Suspense, useEffect} from "react";
import {useDispatch, useSelector} from "react-redux";
import NavBar from "./components/NavBar.jsx";
import EventScenery from "./components/EventScenery.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import {loginSuccess, logout} from "./redux/userSlice.js";
import {initEventTheme} from "./theme/eventThemes.js";

// Route-level code splitting: each page is fetched on first visit instead of
// shipping the whole app in one ~700 kB chunk.
const HomePage = lazy(() => import("./pages/HomePage.jsx"));
const StorePage = lazy(() => import("./pages/StorePage.jsx"));
const CreatePage = lazy(() => import("./pages/CreatePage.jsx"));
const CreateAccount = lazy(() => import("./pages/Accounts/CreateAccount.jsx"));
const Admin = lazy(() => import("./pages/Admin.jsx"));
const Client = lazy(() => import("./pages/Client.jsx"));
const Account = lazy(() => import("./pages/Accounts/Account.jsx"));
const ProfilePage = lazy(() => import("./pages/Accounts/ProfilePage.jsx"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage.jsx"));
const TrackOrderPage = lazy(() => import("./pages/TrackOrderPage.jsx"));
const ForgotPasswordPage = lazy(() => import("./pages/Accounts/ForgotPassword.jsx"));
const ResetPasswordPage = lazy(() => import("./pages/Accounts/ResetPassword.jsx"));
const DocumentationPage = lazy(() => import("./pages/Documentation.jsx"));
const ContactPage = lazy(() => import("./pages/Contact.jsx"));
const OrdersPage = lazy(() => import("./pages/OrdersPage.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));

function RouteFallback() {
  return (
    <Flex justify="center" align="center" minH="40vh">
      <Spinner size="lg" color="teal.400" />
    </Flex>
  );
}

function App() {
  const dispatch = useDispatch();
  const {currentUser} = useSelector((state) => state.user);

  // Apply the admin-selected site-wide event theme for every visitor
  useEffect(() => {
    initEventTheme();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token && !currentUser) {
      fetch("/api/users/me", {
        headers: {Authorization: `Bearer ${token}`},
      })
        .then((res) => {
          if (res.ok) return res.json();
          // Expired/invalid token: clear it so the app stops retrying forever.
          if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("token");
            dispatch(logout());
          }
          return null;
        })
        .then((user) => {
          if (user) dispatch(loginSuccess({user, token}));
        })
        .catch(() => {});
    }
  }, [currentUser, dispatch]);

  return (
    <>
      <Box minH={"100vh"} className="app-shell">
        <EventScenery />
        <NavBar />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/StorePage" element={<StorePage />} />
            <Route path="/create" element={<ProtectedRoute adminOnly><CreatePage /></ProtectedRoute>} />
            <Route path="/createAccount" element={<CreateAccount />} />
            <Route path="/admin" element={<ProtectedRoute adminOnly><Admin /></ProtectedRoute>} />
            <Route path="/client" element={<Client />} />
            <Route path="/account" element={<Account />} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
            <Route path="/checkout/:id" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
            <Route path="/track" element={<TrackOrderPage />} />
            <Route path="/track/:trackingNumber" element={<TrackOrderPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/documentation" element={<DocumentationPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Box>
    </>
  );
}

export default App;

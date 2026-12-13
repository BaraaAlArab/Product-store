import {Box, Button, Container, Heading, Input, Text, VStack} from "@chakra-ui/react";
import {useState} from "react";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {toaster} from "../../components/ui/toaster.jsx";

function ResetPasswordPage() {
  const {state} = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(state?.email || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const devCode = state?.devCode;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      toaster.create({
        title: "Email required",
        description: "Enter the email you requested the code for.",
        type: "error",
        duration: 4000,
      });
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      toaster.create({
        title: "Invalid code",
        description: "Enter the 6-digit code from your email.",
        type: "error",
        duration: 4000,
      });
      return;
    }
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      toaster.create({
        title: "Weak password",
        description: "Password must be at least 8 characters with an uppercase letter and a number.",
        type: "error",
        duration: 5000,
      });
      return;
    }
    if (password !== confirm) {
      toaster.create({title: "Passwords do not match", type: "error", duration: 3000});
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/users/reset-password", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({email: email.trim(), code: code.trim(), newPassword: password}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toaster.create({
          title: "Reset failed",
          description: data.message || "Invalid or expired code.",
          type: "error",
          duration: 5000,
        });
        return;
      }
      toaster.create({
        title: "Password reset!",
        description: "You can now sign in with your new password.",
        type: "success",
        duration: 5000,
      });
      navigate("/account");
    } catch {
      toaster.create({title: "Network error", type: "error", duration: 4000});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container maxW="sm" py={20} className="anim-fade-in-up">
      <Box p={8} rounded="2xl" className="hero-gradient">
        <VStack spacing={5} align="stretch">
          <VStack spacing={2} align="center">
            <Heading fontFamily="var(--font-heading)" size="lg">
              <span className="gradient-text">Set a new password</span>
            </Heading>
            <Text fontSize="sm" color="gray.500" textAlign="center">
              Enter the 6-digit code we emailed you, then choose a new password.
            </Text>
          </VStack>

          {devCode && (
            <Text fontSize="sm" textAlign="center" color="orange.500">
              Dev code: <strong>{devCode}</strong>
            </Text>
          )}

          <form onSubmit={handleSubmit}>
            <VStack spacing={4}>
              <Input
                type="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                bg="white"
                _dark={{bg: "gray.900"}}
              />
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                bg="white"
                _dark={{bg: "gray.900"}}
                textAlign="center"
                letterSpacing="0.5em"
                fontSize="lg"
              />
              <Input
                type="password"
                placeholder="New password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                bg="white"
                _dark={{bg: "gray.900"}}
              />
              <Input
                type="password"
                placeholder="Confirm new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                bg="white"
                _dark={{bg: "gray.900"}}
              />
              <Button className="btn-gradient" type="submit" w="full" rounded="xl" loading={submitting} loadingText="Resetting…">
                Reset password
              </Button>
            </VStack>
          </form>
          <Text fontSize="sm" textAlign="center" color="gray.500">
            Didn&apos;t get a code?{" "}
            <Link to="/forgot-password" style={{color: "#0d9488", fontWeight: 600}}>Send a new one</Link>
          </Text>
        </VStack>
      </Box>
    </Container>
  );
}

export default ResetPasswordPage;

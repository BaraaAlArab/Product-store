import {Component} from "react";
import {Button, Heading, Text, VStack} from "@chakra-ui/react";

/**
 * Catches render errors so one broken page cannot blank the whole app.
 */
class ErrorBoundary extends Component {
  state = {error: null};

  static getDerivedStateFromError(error) {
    return {error};
  }

  componentDidCatch(error, info) {
    console.error("Render error:", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <VStack gap={4} justify="center" minH="60vh" p={6} textAlign="center">
        <Heading size="lg">Something went wrong</Heading>
        <Text color="gray.500">
          Please reload the page. If it keeps happening, contact support.
        </Text>
        <Button colorPalette="teal" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </VStack>
    );
  }
}

export default ErrorBoundary;

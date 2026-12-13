import {Button, Container, Heading, Text, VStack} from "@chakra-ui/react";
import {Link} from "react-router-dom";

function NotFound() {
  return (
    <Container maxW="md" py={24} className="anim-fade-in-up">
      <VStack gap={4} textAlign="center">
        <Heading size="2xl" className="gradient-text">404</Heading>
        <Text color="gray.500">That page does not exist.</Text>
        <Link to="/">
          <Button className="btn-gradient" rounded="xl">Back to products</Button>
        </Link>
      </VStack>
    </Container>
  );
}

export default NotFound;

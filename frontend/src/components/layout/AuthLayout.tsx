import { Box, Container } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <Container maxW="md" py={10}>
      <Box 
        bg="white" 
        p={8} 
        rounded="lg" 
        shadow="md"
      >
        <Outlet />
      </Box>
    </Container>
  );
}

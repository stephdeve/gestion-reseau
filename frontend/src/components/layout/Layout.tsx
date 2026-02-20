import { Outlet } from 'react-router-dom';
import { Box } from '@chakra-ui/react';

export function Layout() {
  return (
    <Box minH="100vh" bg="gray.50">
      <Outlet />
    </Box>
  );
}

import { Flex, Box } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export function ChatLayout() {
  return (
    <Flex h="calc(100vh - 60px)" mt="60px">
      <Sidebar />
      <Box
        flex="1"
        bg="white"
        borderLeft="1px solid"
        borderColor="gray.200"
        ml={{ base: 0, md: '320px' }}
        minW={0}
        position="relative"
      >
        <Outlet />
      </Box>
    </Flex>
  );
}

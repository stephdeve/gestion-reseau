import { Box, Text, Badge, Flex } from '@chakra-ui/react';
import { Link as RouterLink } from 'react-router-dom';

type ConversationItemProps = {
  id: string;
  name: string;
  lastMessage: string;
  unreadCount: number;
};

export function ConversationItem({ id, name, lastMessage, unreadCount }: ConversationItemProps) {
  return (
    <Box
      as={RouterLink}
      to={`/chat/${id}`}
      p={4}
      _hover={{ bg: 'gray.50' }}
      transition="background-color 0.2s"
      position="relative"
    >
      <Flex justify="space-between" align="center" mb={1}>
        <Text fontWeight="medium" isTruncated>{name}</Text>
        {unreadCount > 0 && (
          <Badge colorScheme="blue" borderRadius="full" px={2}>
            {unreadCount}
          </Badge>
        )}
      </Flex>
      <Text 
        fontSize="sm" 
        color="gray.600" 
        noOfLines={1}
        pr={unreadCount > 0 ? '30px' : 0}
      >
        {lastMessage}
      </Text>
    </Box>
  );
}

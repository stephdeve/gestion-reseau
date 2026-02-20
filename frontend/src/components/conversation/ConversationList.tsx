import { VStack } from '@chakra-ui/react';
import { ConversationItem } from './ConversationItem';

type Conversation = {
  id: string;
  name: string;
  lastMessage: string;
  unreadCount: number;
};

type ConversationListProps = {
  conversations: Conversation[];
};

export function ConversationList({ conversations }: ConversationListProps) {
  return (
    <VStack spacing={0} align="stretch" divider={<div style={{ borderTop: '1px solid #E2E8F0' }} />}>
      {conversations.map(conversation => (
        <ConversationItem 
          key={conversation.id}
          id={conversation.id}
          name={conversation.name}
          lastMessage={conversation.lastMessage}
          unreadCount={conversation.unreadCount}
        />
      ))}
    </VStack>
  );
}

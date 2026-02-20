import { Outlet, useLocation, Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Flex,
  HStack,
  VStack,
  Icon,
  IconButton,
  Text,
  useColorMode,
  useColorModeValue,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  useDisclosure,
  Divider,
  Link,
} from '@chakra-ui/react';
import {
  FiMenu,
  FiMessageSquare,
  FiServer,
  FiActivity,
  FiWifi,
  FiGlobe,
  FiUser,
  FiSettings,
  FiSun,
  FiMoon,
} from 'react-icons/fi';

type NavItem = {
  label: string;
  to: string;
  icon: any;
};

const navItems: NavItem[] = [
  { label: 'Messagerie', to: '/', icon: FiMessageSquare },
  { label: 'Appareils', to: '/devices', icon: FiServer },
  { label: 'Network Access', to: '/network-access', icon: FiActivity },
  { label: 'Routeurs', to: '/routers', icon: FiGlobe },
  { label: 'MikroTik', to: '/mikrotik', icon: FiWifi },
  { label: 'Profil', to: '/profile', icon: FiUser },
  { label: 'Paramètres', to: '/settings', icon: FiSettings },
];

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const bg = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const activeBg = useColorModeValue('gray.100', 'gray.700');
  const hoverBg = useColorModeValue('gray.50', 'gray.700');
  const textColor = useColorModeValue('gray.800', 'whiteAlpha.900');
  const muted = useColorModeValue('gray.500', 'gray.400');

  return (
    <Box bg={bg} borderRightWidth="1px" borderColor={borderColor} h="100%" w="260px" p={4}>
      <Text fontWeight="bold" fontSize="lg" color={textColor} mb={1}>
        Network Manager
      </Text>
      <Text fontSize="sm" color={muted} mb={4}>
        Dashboard
      </Text>
      <Divider mb={3} />
      <VStack align="stretch" spacing={1}>
        {navItems.map((item) => {
          const isActive = location.pathname === item.to;
          return (
            <Link
              as={RouterLink}
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              _hover={{ textDecoration: 'none', bg: hoverBg }}
              bg={isActive ? activeBg : 'transparent'}
              borderRadius="md"
              px={3}
              py={2}
            >
              <HStack spacing={3}>
                <Icon as={item.icon} />
                <Text>{item.label}</Text>
              </HStack>
            </Link>
          );
        })}
      </VStack>
    </Box>
  );
}

export function DashboardLayout() {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const location = useLocation();
  const { colorMode, toggleColorMode } = useColorMode();
  const bg = useColorModeValue('gray.50', 'gray.900');

  return (
    <Flex minH="100vh" bg={bg}>
      <Box display={{ base: 'none', md: 'block' }} position="fixed" top={0} left={0} bottom={0}>
        <SidebarNav />
      </Box>

      <Box flex="1" ml={{ base: 0, md: '260px' }}>
        <Box
          as="header"
          position="sticky"
          top={0}
          zIndex="sticky"
          bg={useColorModeValue('white', 'gray.800')}
          borderBottomWidth="1px"
          borderColor={useColorModeValue('gray.200', 'gray.700')}
          px={4}
          py={3}
        >
          <HStack justify="space-between">
            <HStack spacing={3}>
              <IconButton
                aria-label="Ouvrir le menu"
                icon={<FiMenu />}
                display={{ base: 'inline-flex', md: 'none' }}
                onClick={onOpen}
                variant="ghost"
              />
              <Text fontWeight="semibold">{navItems.find((n) => n.to === location.pathname)?.label ?? 'Messagerie'}</Text>
            </HStack>

            <IconButton
              aria-label="Changer le thème"
              icon={colorMode === 'light' ? <FiMoon /> : <FiSun />}
              onClick={toggleColorMode}
              variant="ghost"
            />
          </HStack>
        </Box>

        <Box as="main" p={{ base: 4, md: 6 }}>
          <Outlet />
        </Box>
      </Box>

      <Drawer isOpen={isOpen} placement="left" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent>
          <DrawerHeader>Menu</DrawerHeader>
          <DrawerBody p={0}>
            <SidebarNav onNavigate={onClose} />
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </Flex>
  );
}

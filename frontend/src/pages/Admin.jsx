import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Box,
  Button,
  Badge,
  Checkbox,
  Container,
  Flex,
  Heading,
  HStack,
  Icon,
  Input,
  SimpleGrid,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { toaster } from "../components/ui/toaster.jsx";
import ThemeSwitcher from "../components/admin/ThemeSwitcher.jsx";
import {
  HiChevronDown,
  HiChevronUp,
  HiOutlineEnvelope,
  HiOutlineMagnifyingGlass,
  HiOutlineUsers,
  HiOutlineShoppingBag,
  HiOutlineCog6Tooth,
  HiOutlineTruck,
} from "react-icons/hi2";

const orderStatus = ["pending", "processing", "shipped", "delivered", "cancelled"];

const statusMeta = {
  pending: { color: "gray", next: "processing", label: "Confirm" },
  processing: { color: "blue", next: "shipped", label: "Mark shipped" },
  shipped: { color: "purple", next: "delivered", label: "Confirm delivery" },
  delivered: { color: "green", next: null },
  cancelled: { color: "red", next: null },
};

const statusCounts = (orders) =>
  orderStatus.reduce(
    (acc, status) => ({ ...acc, [status]: orders.filter((o) => o.status === status).length }),
    {},
  );

// Every dashboard table lives in one of these so it can be opened/closed on
// its own while its counters stay visible in the header.
function SectionCard({ title, icon, badges, open, onToggle, children }) {
  return (
    <Box
      bg="white"
      _dark={{ bg: "gray.900", borderColor: "gray.800" }}
      border="1px solid"
      borderColor="gray.100"
      rounded="2xl"
      overflow="hidden"
    >
      <Flex
        as="header"
        align="center"
        justify="space-between"
        gap={3}
        p={{ base: 3, md: 4 }}
        wrap="wrap"
      >
        <HStack gap={2} flexWrap="wrap">
          <Flex
            boxSize="36px"
            rounded="xl"
            align="center"
            justify="center"
            bg="teal.50"
            color="teal.600"
            _dark={{ bg: "teal.900", color: "teal.200" }}
          >
            <Icon as={icon} boxSize={5} />
          </Flex>
          <Heading as="h2" size="md" mr={1}>
            {title}
          </Heading>
          {badges}
        </HStack>
        <Button size="sm" variant="outline" onClick={onToggle} aria-expanded={open}>
          <Icon as={open ? HiChevronUp : HiChevronDown} boxSize={4} />
          {open ? "Close" : "Open"}
        </Button>
      </Flex>
      {open && (
        <Box px={{ base: 3, md: 4 }} pb={{ base: 3, md: 4 }} className="anim-fade-in-up">
          {children}
        </Box>
      )}
    </Box>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <Flex position="relative" align="center" maxW={{ base: "full", md: "sm" }}>
      <Icon
        as={HiOutlineMagnifyingGlass}
        boxSize={4}
        color="gray.400"
        position="absolute"
        left={3}
        pointerEvents="none"
      />
      <Input
        size="sm"
        ps={9}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        bg="white"
        _dark={{ bg: "gray.800" }}
        rounded="lg"
      />
    </Flex>
  );
}

function Admin() {
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingUserId, setEditingUserId] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", role: "" });
  const [saving, setSaving] = useState(false);
  const [messages, setMessages] = useState([]);
  const [openSections, setOpenSections] = useState({
    orders: true,
    messages: true,
    users: true,
  });
  const [orderSearch, setOrderSearch] = useState("");
  const [messageSearch, setMessageSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [selectedMessages, setSelectedMessages] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const token = localStorage.getItem("token");
  const { currentUser } = useSelector((state) => state.user);
  const navigate = useNavigate();
  const isAdmin = currentUser?.role === "admin";

  useEffect(() => {
    if (!token) {
      navigate("/account", { replace: true });
      return;
    }
    if (currentUser && !isAdmin) {
      navigate("/");
    }
  }, [token, currentUser, isAdmin, navigate]);

  const fetchUsers = async () => {
    try {
      const res = await fetch("/api/users/admin/users", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Unauthorized");
      const data = await res.json();
      setUsers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrders = async () => {
    try {
      const res = await fetch("/api/orders/admin/all", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Unauthorized");
      const data = await res.json();
      setOrders(data.orders || []);
    } catch {
      // orders are secondary; don't block the page
    }
  };

  const fetchMessages = async () => {
    try {
      const res = await fetch("/api/contact/admin/messages", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Unauthorized");
      const data = await res.json();
      setMessages(data);
    } catch {
      // messages are secondary; don't block the page
    }
  };

  useEffect(() => {
    if (!token) return;
    fetchUsers();
    fetchOrders();
    fetchMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Search filters — section counters always show totals, tables show only
  // the rows matching the query.
  const normalized = (value) => String(value ?? "").toLowerCase();

  const orderTerm = orderSearch.trim().toLowerCase();
  const visibleOrders = orderTerm
    ? orders.filter((o) =>
        [
          o.trackingNumber,
          o.status,
          o.total,
          o.shipping?.name,
          o.shipping?.city,
          o.shipping?.phone,
          o.shipping?.address,
          ...(o.items || []).map((item) => item.name),
        ].some((value) => normalized(value).includes(orderTerm)),
      )
    : orders;

  const messageTerm = messageSearch.trim().toLowerCase();
  const visibleMessages = messageTerm
    ? messages.filter((m) =>
        [m.name, m.email, m.message].some((value) =>
          normalized(value).includes(messageTerm),
        ),
      )
    : messages;

  const userTerm = userSearch.trim().toLowerCase();
  const visibleUsers = userTerm
    ? users.filter((u) =>
        [u.name, u.email, u.role].some((value) =>
          normalized(value).includes(userTerm),
        ),
      )
    : users;

  const visibleMessageIds = visibleMessages.map((m) => m._id);
  const selectedVisibleCount = visibleMessageIds.filter((id) =>
    selectedMessages.includes(id),
  ).length;
  const allVisibleSelected =
    visibleMessageIds.length > 0 && selectedVisibleCount === visibleMessageIds.length;
  const someVisibleSelected = selectedVisibleCount > 0;

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return;
    try {
      const response = await fetch(`/api/users/admin/users/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setUsers(users.filter((u) => u._id !== id));
        toaster.create({ title: "User deleted.", type: "success", duration: 3000 });
      } else {
        toaster.create({ title: "Failed to delete user.", type: "error", duration: 3000 });
      }
    } catch {
      toaster.create({ title: "Network error", description: "Could not reach the server.", type: "error", duration: 4000 });
    }
  };

  const handleEditClick = (user) => {
    setEditingUserId(user._id);
    setEditForm({ name: user.name, email: user.email, role: user.role });
  };

  const handleSave = async (id) => {
    setSaving(true);
    try {
      const response = await fetch(`/api/users/admin/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(editForm),
      });
      if (response.ok) {
        setUsers(users.map((u) => (u._id === id ? { ...u, ...editForm } : u)));
        setEditingUserId(null);
        toaster.create({ title: "User updated.", type: "success", duration: 3000 });
      } else {
        toaster.create({ title: "Failed to update user.", type: "error", duration: 3000 });
      }
    } catch {
      toaster.create({ title: "Network error", description: "Could not reach the server.", type: "error", duration: 4000 });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMessageRead = async (id) => {
    try {
      const res = await fetch(`/api/contact/admin/messages/${id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const updated = await res.json();
        setMessages((prev) => prev.map((m) => (m._id === id ? updated : m)));
      } else {
        toaster.create({ title: "Failed to update message.", type: "error", duration: 3000 });
      }
    } catch {
      toaster.create({ title: "Network error", description: "Could not reach the server.", type: "error", duration: 4000 });
    }
  };

  const handleDeleteMessage = async (id) => {
    if (!window.confirm("Delete this message?")) return;
    try {
      const res = await fetch(`/api/contact/admin/messages/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setMessages((prev) => prev.filter((m) => m._id !== id));
        setSelectedMessages((prev) => prev.filter((x) => x !== id));
        toaster.create({ title: "Message deleted.", type: "success", duration: 3000 });
      } else {
        toaster.create({ title: "Failed to delete message.", type: "error", duration: 3000 });
      }
    } catch {
      toaster.create({ title: "Network error", description: "Could not reach the server.", type: "error", duration: 4000 });
    }
  };

  const toggleSection = (key) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleMessageSelection = (id, checked) =>
    setSelectedMessages((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );

  const toggleSelectAllMessages = (checked) => {
    const visibleIds = visibleMessages.map((m) => m._id);
    setSelectedMessages((prev) => {
      if (!checked) return prev.filter((id) => !visibleIds.includes(id));
      return [...new Set([...prev, ...visibleIds])];
    });
  };

  const handleBulkRead = async (read) => {
    const targets = messages.filter(
      (m) => selectedMessages.includes(m._id) && Boolean(m.read) !== read,
    );
    if (targets.length === 0) {
      toaster.create({
        title: `Selected messages are already ${read ? "read" : "unread"}.`,
        type: "info",
        duration: 2500,
      });
      return;
    }
    setBulkBusy(true);
    try {
      const updated = await Promise.all(
        targets.map(async (m) => {
          const res = await fetch(`/api/contact/admin/messages/${m._id}`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error("Failed");
          return res.json();
        }),
      );
      const byId = new Map(updated.map((m) => [m._id, m]));
      setMessages((prev) => prev.map((m) => byId.get(m._id) || m));
      setSelectedMessages((prev) => prev.filter((id) => !byId.has(id)));
      toaster.create({
        title: `${updated.length} message${updated.length === 1 ? "" : "s"} marked as ${read ? "read" : "unread"}.`,
        type: "success",
        duration: 3000,
      });
    } catch {
      toaster.create({
        title: "Failed to update selected messages.",
        description: "Could not reach the server.",
        type: "error",
        duration: 4000,
      });
      fetchMessages();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDeleteMessages = async () => {
    if (selectedMessages.length === 0) return;
    if (
      !window.confirm(
        `Delete ${selectedMessages.length} selected message${selectedMessages.length === 1 ? "" : "s"}?`,
      )
    ) {
      return;
    }
    const ids = [...selectedMessages];
    setBulkBusy(true);
    try {
      await Promise.all(
        ids.map(async (id) => {
          const res = await fetch(`/api/contact/admin/messages/${id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error("Failed");
        }),
      );
      setMessages((prev) => prev.filter((m) => !ids.includes(m._id)));
      setSelectedMessages([]);
      toaster.create({
        title: `${ids.length} message${ids.length === 1 ? "" : "s"} deleted.`,
        type: "success",
        duration: 3000,
      });
    } catch {
      toaster.create({
        title: "Failed to delete some messages.",
        description: "Could not reach the server.",
        type: "error",
        duration: 4000,
      });
      fetchMessages();
    } finally {
      setBulkBusy(false);
    }
  };

  const applyStatus = async (order, status) => {
    try {
      const response = await fetch(`/api/orders/admin/${order._id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) {
        toaster.create({ title: "Update failed", description: data.message, type: "error", duration: 4000 });
        return;
      }
      setOrders((prev) => prev.map((o) => (o._id === order._id ? { ...o, status: data.order.status } : o)));
      toaster.create({
        title: `Order marked as "${data.order.status}".`,
        description: `Tracking: ${data.order.trackingNumber}`,
        type: "success",
        duration: 3000,
      });
    } catch {
      toaster.create({ title: "Network error", description: "Could not reach the server.", type: "error", duration: 4000 });
    }
  };

  if (!currentUser) return <Text p={8}>Loading…</Text>;
  if (!isAdmin) return null;
  if (loading) return <Text p={8}>Loading dashboard…</Text>;
  if (error) return <Text p={8} color="red.500">Error: {error}</Text>;

  const stats = statusCounts(orders);
  const clientCount = users.filter((u) => u.role === "client").length;
  const activeOrders = orders.filter((o) => ["pending", "processing", "shipped"].includes(o.status));
  const unreadCount = messages.filter((m) => !m.read).length;

  const statCards = [
    { label: "Clients", value: clientCount, icon: HiOutlineUsers, color: "teal.500", bg: "teal.50" },
    { label: "Pending orders", value: stats.pending, icon: HiOutlineShoppingBag, color: "orange.500", bg: "orange.50" },
    { label: "Processing", value: stats.processing, icon: HiOutlineCog6Tooth, color: "blue.500", bg: "blue.50" },
    { label: "Shipped", value: stats.shipped, icon: HiOutlineTruck, color: "teal.400", bg: "teal.50" },
  ];

  return (
    <Container maxW="container.lg" py={8} className="anim-fade-in-up">
      <VStack align="stretch" gap={8}>
        <Flex align="center" justify="space-between" gap={3} wrap="wrap">
          <Heading as="h1" size="lg">
            <span className="gradient-text">Admin Dashboard</span>
          </Heading>
          <HStack gap={2}>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setOpenSections({ orders: true, messages: true, users: true })}
            >
              Expand all
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setOpenSections({ orders: false, messages: false, users: false })}
            >
              Collapse all
            </Button>
          </HStack>
        </Flex>

        {/* Site-wide event theme (admin only) */}
        <ThemeSwitcher />

        {/* Stats */}
        <SimpleGrid columns={{ base: 2, md: 4 }} gap={4}>
          {statCards.map((card) => (
            <Box key={card.label} p={5} rounded="2xl" bg="white" _dark={{ bg: "gray.900", borderColor: "gray.800" }} border="1px solid" borderColor="gray.100">
              <Flex align="center" gap={3}>
                <Flex boxSize="40px" rounded="xl" align="center" justify="center" bg={card.bg} color={card.color}>
                  <card.icon size={20} />
                </Flex>
                <Box>
                  <Text fontSize="2xl" fontWeight="800" lineHeight="1">
                    {card.value}
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    {card.label}
                  </Text>
                </Box>
              </Flex>
            </Box>
          ))}
        </SimpleGrid>

        {/* Orders to confirm */}
        <SectionCard
          title="Order fulfillment"
          icon={HiOutlineShoppingBag}
          open={openSections.orders}
          onToggle={() => toggleSection("orders")}
          badges={
            <>
              <Badge colorPalette="gray" rounded="full" px={2}>
                {orders.length} order{orders.length === 1 ? "" : "s"}
              </Badge>
              <Badge
                colorPalette={activeOrders.length > 0 ? "orange" : "green"}
                rounded="full"
                px={2}
              >
                {activeOrders.length} to act on
              </Badge>
            </>
          }
        >
          <SearchBox
            value={orderSearch}
            onChange={setOrderSearch}
            placeholder="Search tracking number, customer, city or phone…"
          />

          <Box mt={4}>
            {orders.length === 0 ? (
              <Text color="gray.500">No orders yet.</Text>
            ) : visibleOrders.length === 0 ? (
              <Text color="gray.500">No orders match "{orderSearch}".</Text>
            ) : (
              <Box overflowX="auto">
                <Table.Root size="sm" minW="640px">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader>Tracking</Table.ColumnHeader>
                      <Table.ColumnHeader>Customer</Table.ColumnHeader>
                      <Table.ColumnHeader>Total</Table.ColumnHeader>
                      <Table.ColumnHeader>Status</Table.ColumnHeader>
                      <Table.ColumnHeader>Actions</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {visibleOrders.map((order) => {
                      const meta = statusMeta[order.status] || { color: "gray", next: null };
                      const isDone = !meta.next;
                      return (
                        <Table.Row key={order._id}>
                          <Table.Cell>
                            <Text fontWeight="bold" color="teal.500">{order.trackingNumber}</Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text>{order.shipping?.name}</Text>
                            <Text fontSize="xs" color="gray.500">{order.shipping?.city}</Text>
                          </Table.Cell>
                          <Table.Cell fontWeight="bold">${order.total}</Table.Cell>
                          <Table.Cell>
                            <Badge colorPalette={meta.color} rounded="full" px={2}>
                              {order.status}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell>
                            <HStack gap={2}>
                              {!isDone && (
                                <Button size="xs" colorPalette="blue" onClick={() => applyStatus(order, meta.next)}>
                                  {meta.label}
                                </Button>
                              )}
                              {order.status !== "cancelled" && order.status !== "delivered" && (
                                <Button size="xs" variant="outline" colorPalette="red" onClick={() => applyStatus(order, "cancelled")}>
                                  Cancel
                                </Button>
                              )}
                            </HStack>
                          </Table.Cell>
                        </Table.Row>
                      );
                    })}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}
          </Box>
        </SectionCard>

        {/* Contact messages */}
        <SectionCard
          title="Messages"
          icon={HiOutlineEnvelope}
          open={openSections.messages}
          onToggle={() => toggleSection("messages")}
          badges={
            <>
              <Badge colorPalette="gray" rounded="full" px={2}>
                {messages.length} message{messages.length === 1 ? "" : "s"}
              </Badge>
              <Badge
                colorPalette={unreadCount > 0 ? "orange" : "green"}
                rounded="full"
                px={2}
              >
                {unreadCount} unread
              </Badge>
            </>
          }
        >
          <SearchBox
            value={messageSearch}
            onChange={setMessageSearch}
            placeholder="Search sender, email or message…"
          />

          {selectedMessages.length > 0 && (
            <Flex
              align="center"
              justify="space-between"
              gap={3}
              wrap="wrap"
              mt={4}
              p={3}
              rounded="xl"
              bg="teal.50"
              _dark={{ bg: "teal.900" }}
            >
              <Text fontSize="sm" fontWeight="semibold">
                {selectedMessages.length} selected
              </Text>
              <HStack gap={2} wrap="wrap">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleBulkRead(true)}
                  loading={bulkBusy}
                >
                  Mark read
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleBulkRead(false)}
                  loading={bulkBusy}
                >
                  Mark unread
                </Button>
                <Button
                  size="xs"
                  colorPalette="red"
                  variant="outline"
                  onClick={handleBulkDeleteMessages}
                  loading={bulkBusy}
                >
                  Delete
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setSelectedMessages([])}>
                  Clear
                </Button>
              </HStack>
            </Flex>
          )}

          <Box mt={4}>
            {messages.length === 0 ? (
              <Text color="gray.500">No messages yet.</Text>
            ) : visibleMessages.length === 0 ? (
              <Text color="gray.500">No messages match "{messageSearch}".</Text>
            ) : (
              <Box overflowX="auto">
                <Table.Root size="sm" minW="760px">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader w="1%">
                        <Checkbox.Root
                          size="sm"
                          checked={
                            allVisibleSelected
                              ? true
                              : someVisibleSelected
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={(e) =>
                            toggleSelectAllMessages(e.checked === true)
                          }
                          aria-label="Select all visible messages"
                        >
                          <Checkbox.HiddenInput />
                          <Checkbox.Control />
                        </Checkbox.Root>
                      </Table.ColumnHeader>
                      <Table.ColumnHeader>From</Table.ColumnHeader>
                      <Table.ColumnHeader>Message</Table.ColumnHeader>
                      <Table.ColumnHeader>Date</Table.ColumnHeader>
                      <Table.ColumnHeader>Actions</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {visibleMessages.map((m) => (
                      <Table.Row
                        key={m._id}
                        bg={
                          selectedMessages.includes(m._id)
                            ? "teal.50"
                            : m.read
                              ? undefined
                              : "orange.50"
                        }
                        _dark={{
                          bg: selectedMessages.includes(m._id)
                            ? "teal.900"
                            : m.read
                              ? undefined
                              : "whiteAlpha.100",
                        }}
                      >
                        <Table.Cell>
                          <Checkbox.Root
                            size="sm"
                            checked={selectedMessages.includes(m._id)}
                            onCheckedChange={(e) =>
                              toggleMessageSelection(m._id, e.checked === true)
                            }
                            aria-label={`Select message from ${m.name}`}
                          >
                            <Checkbox.HiddenInput />
                            <Checkbox.Control />
                          </Checkbox.Root>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontWeight="bold">{m.name}</Text>
                          <Text fontSize="xs" color="gray.500">{m.email}</Text>
                        </Table.Cell>
                        <Table.Cell maxW="360px">
                          <Text fontSize="sm" whiteSpace="pre-wrap">{m.message}</Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.500">
                            {new Date(m.createdAt).toLocaleDateString()}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <HStack gap={2}>
                            <Button size="xs" variant="outline" onClick={() => handleToggleMessageRead(m._id)}>
                              {m.read ? "Mark unread" : "Mark read"}
                            </Button>
                            <Button size="xs" colorPalette="red" variant="outline" onClick={() => handleDeleteMessage(m._id)}>
                              Delete
                            </Button>
                          </HStack>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}
          </Box>
        </SectionCard>

        {/* Users management */}
        <SectionCard
          title="Users"
          icon={HiOutlineUsers}
          open={openSections.users}
          onToggle={() => toggleSection("users")}
          badges={
            <>
              <Badge colorPalette="gray" rounded="full" px={2}>
                {users.length} user{users.length === 1 ? "" : "s"}
              </Badge>
              <Badge colorPalette="indigo" rounded="full" px={2}>
                {clientCount} client{clientCount === 1 ? "" : "s"}
              </Badge>
            </>
          }
        >
          <SearchBox
            value={userSearch}
            onChange={setUserSearch}
            placeholder="Search name, email or role…"
          />

          <Box mt={4}>
            {users.length === 0 ? (
              <Text color="gray.500">No users yet.</Text>
            ) : visibleUsers.length === 0 ? (
              <Text color="gray.500">No users match "{userSearch}".</Text>
            ) : (
              <Box overflowX="auto">
                <Table.Root size="sm" minW="720px">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader>Name</Table.ColumnHeader>
                      <Table.ColumnHeader>Email</Table.ColumnHeader>
                      <Table.ColumnHeader>Role</Table.ColumnHeader>
                      <Table.ColumnHeader>Action</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {visibleUsers.map((user) => (
                      <Table.Row key={user._id}>
                        <Table.Cell>
                          {editingUserId === user._id ? (
                            <Input size="sm" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                          ) : (
                            user.name
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          {editingUserId === user._id ? (
                            <Input size="sm" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
                          ) : (
                            user.email
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          {editingUserId === user._id ? (
                            <select
                              value={editForm.role}
                              onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                              style={{ padding: "4px 8px", borderRadius: 6 }}
                            >
                              <option value="client">Client</option>
                              <option value="admin">Admin</option>
                            </select>
                          ) : (
                            user.role
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          {editingUserId === user._id ? (
                            <HStack gap={2}>
                              <Button size="sm" colorPalette="blue" onClick={() => handleSave(user._id)} loading={saving}>
                                Save
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditingUserId(null)}>
                                Cancel
                              </Button>
                            </HStack>
                          ) : (
                            <HStack gap={2}>
                              <Button size="sm" onClick={() => handleEditClick(user)}>
                                Edit
                              </Button>
                              <Button size="sm" colorPalette="red" variant="outline" onClick={() => handleDelete(user._id)}>
                                Delete
                              </Button>
                            </HStack>
                          )}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}
          </Box>
        </SectionCard>
      </VStack>
    </Container>
  );
}

export default Admin;
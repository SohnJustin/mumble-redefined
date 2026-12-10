export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
};

export type Channel = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
};

export type ChannelMember = {
  channel_id: string;
  user_id: string;
  role: "owner" | "member";
  joined_at: string;
};

export type Message = {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  created_at: string;
};

export type DmConversation = {
  id: string;
  participant_a: string;
  participant_b: string;
  created_at: string;
};

export type DmMessage = {
  id: string;
  conversation_id: string;
  author_id: string;
  content: string;
  created_at: string;
};

/** A message joined with its author's profile for display. */
export type MessageWithAuthor = Message & {
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
};

export type DmMessageWithAuthor = DmMessage & {
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
};

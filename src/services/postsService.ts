import { requireSupabase } from '../lib/supabase';
import type { Comment, FeedScope, FeedSort, Post } from '../types';

interface RawPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  author:
    | {
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
      }
    | Array<{
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
      }>;
  likes: Array<{ count: number }>;
  comments: Array<{ count: number }>;
}

async function hydratePosts(
  rows: RawPostRow[],
  currentUserId: string
): Promise<Post[]> {
  if (rows.length === 0) return [];
  const supabase = requireSupabase();
  const postIds = rows.map((r) => r.id);

  const { data: myLikes, error: likesError } = await supabase
    .from('likes')
    .select('post_id')
    .eq('user_id', currentUserId)
    .in('post_id', postIds);

  if (likesError) throw likesError;
  const likedPostIds = new Set((myLikes || []).map((item) => item.post_id));

  return rows.map((row) => {
    const authorObj = Array.isArray(row.author) ? row.author[0] : row.author;
    return {
      id: row.id,
      author_id: row.author_id,
      content: row.content,
      image_url: row.image_url,
      created_at: row.created_at,
      updated_at: row.updated_at,
      author: authorObj || {
        id: row.author_id,
        username: null,
        full_name: 'Пользователь',
        avatar_url: null,
      },
      likes_count: row.likes?.[0]?.count ?? 0,
      comments_count: row.comments?.[0]?.count ?? 0,
      liked_by_me: likedPostIds.has(row.id),
    };
  });
}

export async function fetchFeedPosts(params: {
  currentUserId: string;
  scope: FeedScope;
  sort: FeedSort;
  page: number;
  pageSize?: number;
  authorId?: string;
}): Promise<{ posts: Post[]; hasMore: boolean }> {
  const { currentUserId, scope, sort, page, pageSize = 10, authorId } = params;
  const supabase = requireSupabase();

  let allowedAuthorIds: string[] | null = null;

  if (authorId) {
    allowedAuthorIds = [authorId];
  } else if (scope === 'following') {
    const { data: follows, error: followsErr } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', currentUserId);

    if (followsErr) throw followsErr;
    const ids = (follows || []).map((f) => f.following_id);
    ids.push(currentUserId);
    allowedAuthorIds = ids;
  }

  const from = page * pageSize;
  const to = from + pageSize; // fetch +1 to detect hasMore

  let query = supabase
    .from('posts')
    .select(
      `
      id, author_id, content, image_url, created_at, updated_at,
      author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
      likes(count),
      comments(count)
    `
    )
    .order('created_at', { ascending: sort === 'oldest' })
    .range(from, to);

  if (allowedAuthorIds) {
    query = query.in('author_id', allowedAuthorIds);
  }

  const { data, error } = await query;
  if (error) throw error;

  const rawRows = (data || []) as unknown as RawPostRow[];
  const hasMore = rawRows.length > pageSize;
  const sliced = hasMore ? rawRows.slice(0, pageSize) : rawRows;
  const posts = await hydratePosts(sliced, currentUserId);

  return { posts, hasMore };
}

export async function fetchPostById(
  postId: string,
  currentUserId: string
): Promise<Post | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('posts')
    .select(
      `
      id, author_id, content, image_url, created_at, updated_at,
      author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
      likes(count),
      comments(count)
    `
    )
    .eq('id', postId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], currentUserId);
  return hydrated[0] || null;
}

export async function createPost(params: {
  authorId: string;
  content: string;
  imageUrl: string | null;
}): Promise<Post> {
  const trimmed = params.content.trim();
  if (!trimmed && !params.imageUrl) {
    throw new Error('Добавьте текст или изображение к публикации');
  }
  if (trimmed.length > 2000) {
    throw new Error('Текст публикации не должен превышать 2000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: params.authorId,
      content: trimmed,
      image_url: params.imageUrl,
    })
    .select(
      `
      id, author_id, content, image_url, created_at, updated_at,
      author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
      likes(count),
      comments(count)
    `
    )
    .single();

  if (error) throw error;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], params.authorId);
  return hydrated[0];
}

export async function updatePost(params: {
  postId: string;
  authorId: string;
  content: string;
}): Promise<Post> {
  const trimmed = params.content.trim();
  if (!trimmed) {
    throw new Error('Текст публикации не может быть пустым');
  }
  if (trimmed.length > 2000) {
    throw new Error('Текст публикации не должен превышать 2000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('posts')
    .update({ content: trimmed })
    .eq('id', params.postId)
    .eq('author_id', params.authorId)
    .select(
      `
      id, author_id, content, image_url, created_at, updated_at,
      author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
      likes(count),
      comments(count)
    `
    )
    .single();

  if (error) throw error;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], params.authorId);
  return hydrated[0];
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', authorId);

  if (error) throw error;
}

export async function togglePostLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase
      .from('likes')
      .insert({ post_id: postId, user_id: userId });
    // Защита от повторного лайка по уникальному ограничению
    if (error && error.code !== '23505') {
      throw error;
    }
    return true;
  }
}

export async function fetchComments(postId: string): Promise<Comment[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('comments')
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return ((data || []) as unknown as Array<Comment & { author: Comment['author'] | Comment['author'][] }>).map(
    (row) => ({
      ...row,
      author: Array.isArray(row.author) ? row.author[0] : row.author,
    })
  );
}

export async function createComment(
  postId: string,
  authorId: string,
  content: string
): Promise<Comment> {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Введите текст комментария');
  }
  if (trimmed.length > 1000) {
    throw new Error('Комментарий не должен превышать 1000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, author_id: authorId, content: trimmed })
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .single();

  if (error) throw error;
  const typed = data as unknown as Comment & { author: Comment['author'] | Comment['author'][] };
  return {
    ...typed,
    author: Array.isArray(typed.author) ? typed.author[0] : typed.author,
  };
}

export async function deleteComment(commentId: string, authorId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', authorId);

  if (error) throw error;
}

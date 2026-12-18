export interface RegisterRequest {
  email: string
  password: string
  /** "First Last", entered at sign-up (INC-70). */
  displayName?: string
}

export interface RegisterSuccessResponse {
  memberId: string
  email: string
}

export type RegisterApiErrorCode = 'conflict' | 'validation' | 'network'

export type RegisterApiError =
  | { code: 'conflict' }
  | { code: 'validation'; message?: string }
  | { code: 'network' }
  | { code: 'unexpected'; status: number }

export class RegisterApiException extends Error {
  readonly apiError: RegisterApiError

  constructor(apiError: RegisterApiError) {
    super(RegisterApiException.messageFor(apiError))
    this.name = 'RegisterApiException'
    this.apiError = apiError
  }

  private static messageFor(apiError: RegisterApiError): string {
    if (apiError.code === 'validation') {
      return apiError.message ?? 'invalid'
    }
    if (apiError.code === 'conflict') {
      return 'conflict'
    }
    if (apiError.code === 'network') {
      return 'network'
    }
    return String(apiError.status)
  }
}

export function classifyRegisterError(status: number, body: unknown): RegisterApiError {
  if (status === 409) {
    return { code: 'conflict' }
  }
  if (status === 400) {
    const message = extractErrorString(body)
    return { code: 'validation', message }
  }
  if (status === 0) {
    return { code: 'network' }
  }
  return { code: 'unexpected', status }
}

function extractErrorString(body: unknown): string | undefined {
  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>
    if (typeof obj.detail === 'string') {
      return obj.detail
    }
    if (typeof obj.error === 'string') {
      return obj.error
    }
  }
  return undefined
}

export async function registerMember(
  request: RegisterRequest,
  fetchFn: typeof fetch = fetch,
): Promise<RegisterSuccessResponse> {
  let response: Response
  try {
    response = await fetchFn('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, displayName: request.displayName ?? null }),
    })
  } catch {
    throw new RegisterApiException({ code: 'network' })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (!response.ok) {
    throw new RegisterApiException(classifyRegisterError(response.status, payload))
  }

  const data = payload as RegisterSuccessResponse
  return { memberId: data.memberId, email: data.email }
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginSuccessResponse {
  memberId: string
  email: string
  displayName?: string | null
  token: string
}

export type LoginApiErrorCode = 'invalid_credentials' | 'validation' | 'network'

export type LoginApiError =
  | { code: 'invalid_credentials'; message?: string }
  | { code: 'validation'; message?: string }
  | { code: 'network' }
  | { code: 'unexpected'; status: number }

export class LoginApiException extends Error {
  readonly apiError: LoginApiError

  constructor(apiError: LoginApiError) {
    super(LoginApiException.messageFor(apiError))
    this.name = 'LoginApiException'
    this.apiError = apiError
  }

  private static messageFor(apiError: LoginApiError): string {
    if (apiError.code === 'invalid_credentials') {
      return apiError.message ?? 'invalid_credentials'
    }
    if (apiError.code === 'validation') {
      return apiError.message ?? 'invalid'
    }
    if (apiError.code === 'network') {
      return 'network'
    }
    return String(apiError.status)
  }
}

export function classifyLoginError(status: number, body: unknown): LoginApiError {
  if (status === 401) {
    const message = extractErrorString(body)
    return { code: 'invalid_credentials', message }
  }
  if (status === 400) {
    const message = extractErrorString(body)
    return { code: 'validation', message }
  }
  if (status === 0) {
    return { code: 'network' }
  }
  return { code: 'unexpected', status }
}

export async function loginMember(
  request: LoginRequest,
  fetchFn: typeof fetch = fetch,
): Promise<LoginSuccessResponse> {
  let response: Response
  try {
    response = await fetchFn('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  } catch {
    throw new LoginApiException({ code: 'network' })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (!response.ok) {
    throw new LoginApiException(classifyLoginError(response.status, payload))
  }

  const data = payload as LoginSuccessResponse
  return {
    memberId: data.memberId,
    email: data.email,
    displayName: data.displayName,
    token: data.token,
  }
}

export async function checkEmailExists(
  email: string,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await fetchFn(`/api/auth/check-email?email=${encodeURIComponent(email)}`)
    if (!response.ok) return false
    const data = (await response.json()) as { exists?: boolean }
    return Boolean(data.exists)
  } catch {
    return false
  }
}

export async function getAuthProfile(
  token: string,
  fetchFn: typeof fetch = fetch,
): Promise<LoginSuccessResponse> {
  let response: Response
  try {
    response = await fetchFn('/api/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  } catch {
    throw new LoginApiException({ code: 'network' })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (!response.ok) {
    throw new LoginApiException(classifyLoginError(response.status, payload))
  }

  const data = payload as LoginSuccessResponse
  return {
    memberId: data.memberId,
    email: data.email,
    displayName: data.displayName,
    token,
  }
}

export async function logoutMember(
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  try {
    await fetchFn('/api/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
  } catch {
    // Graceful offline/network failure: client session will still be cleared
  }
}

export type ClubType = 'sport' | 'study' | 'culture' | 'other'
export type ClubColour = 'indigo' | 'sky' | 'orange' | 'teal' | 'green' | 'pink'

export interface ClubDto {
  id: string
  name: string
  description?: string
  role?: string
  inviteCode?: string
  /** INC-71: the club's details; empty for clubs made before. */
  type?: ClubType | null
  address?: string | null
  colour?: ClubColour | null
  contactEmail?: string | null
  website?: string | null
  /** INC-73: set when the club has a logo; changes when the logo changes. */
  logoVersion?: string | null
}

export async function getMemberClubs(
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubDto[]> {
  const res = await fetchFn('/api/auth/me/clubs', {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    throw new Error(`Failed to fetch member clubs (${res.status})`)
  }

  return (await res.json()) as ClubDto[]
}

export async function getClubDetails(
  clubId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubDto> {
  const res = await fetchFn(`/api/clubs/${clubId}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch club details (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubDto
}

export interface ClubMemberDto {
  memberId: string
  displayName: string
  email: string
  role: string
  joinedAtUtc: string
}

export async function getClubMembers(
  clubId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubMemberDto[]> {
  const res = await fetchFn(`/api/clubs/${clubId}/members`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch club members (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubMemberDto[]
}

export async function updateMemberRole(
  clubId: string,
  memberId: string,
  role: 'Club Admin' | 'Club Member',
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubMemberDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/members/${memberId}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ role }),
  })

  if (!res.ok) {
    const error = new Error(`Failed to update member role (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubMemberDto
}

export async function removeClubMember(
  clubId: string,
  memberId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const res = await fetchFn(`/api/clubs/${clubId}/members/${memberId}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to remove club member (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }
}

export interface ClubEventAttendeeDto {
  memberId: string
  displayName: string
  email: string
  rsvpAtUtc: string
}

export interface ClubEventDto {
  id: string
  clubId: string
  title: string
  description?: string | null
  location?: string | null
  /** INC-108: how the event takes place; missing means on site. */
  mode?: 'on_site' | 'online' | 'hybrid'
  /** INC-108: the https meeting link of an online or hybrid event. */
  onlineUrl?: string | null
  startTimeUtc: string
  endTimeUtc: string
  createdByMemberId: string
  createdAtUtc: string
  attendeeCount?: number
  isAttending?: boolean
  attendees?: ClubEventAttendeeDto[]
}

export async function getClubEvents(
  clubId: string,
  options?: { year?: number; month?: number },
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubEventDto[]> {
  const queryParams = new URLSearchParams()
  if (options?.year) queryParams.set('year', String(options.year))
  if (options?.month) queryParams.set('month', String(options.month))

  const queryString = queryParams.toString() ? `?${queryParams.toString()}` : ''
  const res = await fetchFn(`/api/clubs/${clubId}/events${queryString}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch club events (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubEventDto[]
}

export type ClubTaskStatus = 'todo' | 'in_progress' | 'done'

export interface ClubTaskDto {
  id: string
  clubId: string
  title: string
  description?: string | null
  status: ClubTaskStatus
  /** The first assignee, kept for older code; use {@link taskAssignees} instead (INC-89). */
  assigneeMemberId?: string | null
  assigneeDisplayName?: string | null
  createdAtUtc: string
  /** Everyone the task is assigned to (0 to 5), in the order they were assigned (INC-89). */
  assignees?: ClubTaskAssigneeDto[]
  /** Day the task should be done by, as yyyy-mm-dd (INC-75). */
  dueDate?: string | null
  /** The event of this club the task prepares, and its title (INC-75). */
  eventId?: string | null
  eventTitle?: string | null
}

/** The local calendar day of a moment, as yyyy-mm-dd (the format of a task's due date, INC-75). */
export function localDateOf(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export interface ClubTaskAssigneeDto {
  memberId: string
  displayName: string
}

/** The most members one task can be assigned to (INC-89); the API refuses more. */
export const MAX_TASK_ASSIGNEES = 5

/** The assignees of a task; falls back to the single assignee fields of older responses. */
export function taskAssignees(task: ClubTaskDto): ClubTaskAssigneeDto[] {
  if (task.assignees) return task.assignees
  return task.assigneeMemberId
    ? [{ memberId: task.assigneeMemberId, displayName: task.assigneeDisplayName?.trim() ?? '' }]
    : []
}

/** Whether the member is one of the task's assignees, also when they share it with others (INC-89). */
export function isAssignedTo(task: ClubTaskDto, memberId: string | null | undefined): boolean {
  return Boolean(memberId) && taskAssignees(task).some((a) => a.memberId === memberId)
}

export async function getClubTasks(
  clubId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubTaskDto[]> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch club tasks (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubTaskDto[]
}

/** A comment in the discussion of a task (INC-39). */
export interface TaskCommentDto {
  id: string
  taskId: string
  authorMemberId: string
  authorDisplayName: string
  body: string
  createdAtUtc: string
}

/** Reads the discussion of a task, oldest comment first (INC-39). Club members only. */
export async function getTaskComments(
  clubId: string,
  taskId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<TaskCommentDto[]> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks/${taskId}/comments`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch task comments (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as TaskCommentDto[]
}

/** Adds a comment to a task (INC-40). Any club member; the author is the logged-in member. */
export async function addTaskComment(
  clubId: string,
  taskId: string,
  body: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<TaskCommentDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks/${taskId}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ body }),
  })

  if (!res.ok) {
    const error = new Error(`Failed to add task comment (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as TaskCommentDto
}

/** Status of an inventory item (INC-41): borrowed while someone has it, otherwise available. */
export type InventoryItemStatus = 'available' | 'borrowed'

/** The open loan of a borrowed item (INC-43, INC-44). */
export interface InventoryLoanDto {
  borrowerMemberId: string
  borrowerDisplayName: string | null
  borrowedAtUtc: string
  /** Day the borrower expects to bring the item back, as yyyy-MM-dd. */
  expectedReturnDate: string
}

/** Item categories (INC-92). */
export const INVENTORY_CATEGORIES = ['audio_video', 'books', 'keys', 'tools', 'kits', 'kitchen', 'furniture', 'supplies', 'other'] as const
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number]

/** Longest-loan choices in days: 1 week, 2 weeks, 1 month, 2 months (INC-92). */
export const MAX_LOAN_DAY_OPTIONS = [7, 14, 30, 60] as const

/** An item in a club's inventory (INC-41). */
export interface InventoryItemDto {
  id: string
  clubId: string
  name: string
  description: string | null
  category: InventoryCategory
  /** Where the item is kept (INC-92). */
  location: string | null
  /** False when the item stays at the club (INC-92). */
  canBeBorrowed: boolean
  /** The longest a member may borrow it, in days (INC-92). */
  maxLoanDays: number
  status: InventoryItemStatus
  createdAtUtc: string
  /** Set while the item is borrowed, otherwise null. */
  currentLoan: InventoryLoanDto | null
  /** For an available item: its last return (INC-34); null when it was never borrowed. */
  lastReturn: InventoryReturnDto | null
}

/** Who borrowed an item last and who pressed Return: the borrower, or a Club Admin for them (INC-34). */
export interface InventoryReturnDto {
  borrowerMemberId: string
  borrowerDisplayName: string | null
  returnedByMemberId: string | null
  returnedByDisplayName: string | null
  returnedAtUtc: string
}

/**
 * Returns a borrowed item (INC-34): the borrower, or a Club Admin on their behalf.
 * Fails with status 409 when the item is not borrowed any more.
 */
export async function returnInventoryItem(
  clubId: string,
  itemId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<InventoryItemDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/inventory/${itemId}/return`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    let errorDetail = `Failed to return item (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as InventoryItemDto
}

/**
 * Borrows an available item until the expected return date, given as yyyy-MM-dd (INC-43, INC-44).
 * Fails with status 409 when someone else already borrowed the item.
 */
export async function borrowInventoryItem(
  clubId: string,
  itemId: string,
  expectedReturnDate: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<InventoryItemDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/inventory/${itemId}/borrow`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ expectedReturnDate }),
  })

  if (!res.ok) {
    let errorDetail = `Failed to borrow item (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as InventoryItemDto
}

/** Lists the inventory of a club with each item's status, ordered by name (INC-41). Club members only. */
export async function getClubInventory(
  clubId: string,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<InventoryItemDto[]> {
  const res = await fetchFn(`/api/clubs/${clubId}/inventory`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const error = new Error(`Failed to fetch club inventory (${res.status})`) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as InventoryItemDto[]
}

/** Body for adding inventory items (INC-32, INC-92). */
export interface AddInventoryItemPayload {
  name: string
  description?: string
  category?: InventoryCategory
  location?: string
  canBeBorrowed?: boolean
  maxLoanDays?: number
  /** More than one adds numbered items, e.g. "Walkie-talkie 1, 2, 3". */
  quantity?: number
}

/** Adds items to the club's inventory (INC-32, INC-92). Club Admins only; new items are Available. Returns the added items. */
export async function addInventoryItem(
  clubId: string,
  payload: AddInventoryItemPayload,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<InventoryItemDto[]> {
  const res = await fetchFn(`/api/clubs/${clubId}/inventory`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    let errorDetail = `Failed to add item (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as InventoryItemDto[]
}

export interface CreateClubTaskPayload {
  title: string
  description?: string
  /** Up to {@link MAX_TASK_ASSIGNEES} members (INC-89). */
  assigneeMemberIds?: string[]
  /** yyyy-mm-dd (INC-75). */
  dueDate?: string
  /** An event of the same club (INC-75). */
  eventId?: string
}

export interface UpdateClubTaskPayload {
  title: string
  description?: string | null
  /** yyyy-mm-dd, or null for no due date. */
  dueDate: string | null
  /** An event of the same club, or null to remove the link. */
  eventId: string | null
}

/** Edits a task's title, description, due date and linked event (INC-75). Club Admins only. */
export async function updateClubTask(
  clubId: string,
  taskId: string,
  payload: UpdateClubTaskPayload,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubTaskDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks/${taskId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    let errorDetail = `Failed to update task (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubTaskDto
}

/** Creates a task on the club's board (INC-37). Only Club Admins are allowed; the task starts in To Do. */
export async function createClubTask(
  clubId: string,
  payload: CreateClubTaskPayload,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubTaskDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    let errorDetail = `Failed to create task (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubTaskDto
}

/**
 * Moves a task to another column (INC-35). Any club member may do this.
 * Drag and drop (INC-36) uses the same call, so both behave the same way.
 */
export async function updateClubTaskStatus(
  clubId: string,
  taskId: string,
  status: ClubTaskStatus,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubTaskDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks/${taskId}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ status }),
  })

  if (!res.ok) {
    let errorDetail = `Failed to update task status (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubTaskDto
}

/**
 * Replaces the assignees of an existing task (INC-38, INC-89); an empty list clears them.
 * At most {@link MAX_TASK_ASSIGNEES}. Club Admins only.
 */
export async function assignClubTask(
  clubId: string,
  taskId: string,
  assigneeMemberIds: string[],
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubTaskDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/tasks/${taskId}/assignee`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ assigneeMemberIds }),
  })

  if (!res.ok) {
    let errorDetail = `Failed to assign task (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubTaskDto
}

export interface CreateClubRequest {
  name: string
  description?: string
  type?: ClubType
  address?: string
  colour?: ClubColour
  contactEmail?: string
  website?: string
}

export type CreateClubApiError =
  | { code: 'validation'; message?: string }
  | { code: 'unauthorized' }
  | { code: 'network' }
  | { code: 'unexpected'; status: number }

export class CreateClubApiException extends Error {
  readonly apiError: CreateClubApiError

  constructor(apiError: CreateClubApiError) {
    super(CreateClubApiException.messageFor(apiError))
    this.name = 'CreateClubApiException'
    this.apiError = apiError
  }

  private static messageFor(apiError: CreateClubApiError): string {
    if (apiError.code === 'validation') {
      return apiError.message ?? 'validation_failed'
    }
    if (apiError.code === 'unauthorized') {
      return 'unauthorized'
    }
    if (apiError.code === 'network') {
      return 'network'
    }
    return String(apiError.status)
  }
}

export async function createClub(
  request: CreateClubRequest,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubDto> {
  let response: Response
  try {
    response = await fetchFn('/api/clubs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(request),
    })
  } catch {
    throw new CreateClubApiException({ code: 'network' })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (response.status === 401) {
    throw new CreateClubApiException({ code: 'unauthorized' })
  }

  if (response.status === 400) {
    const message = extractErrorString(payload)
    throw new CreateClubApiException({ code: 'validation', message })
  }

  if (!response.ok) {
    throw new CreateClubApiException({ code: 'unexpected', status: response.status })
  }

  const data = payload as { id: string; name: string; description?: string; role: string; inviteCode?: string }
  return {
    id: data.id,
    name: data.name,
    description: data.description,
    role: data.role,
    inviteCode: data.inviteCode,
  }
}

export interface JoinClubRequest {
  code: string
}

export type JoinClubApiError =
  | { code: 'validation'; message?: string }
  | { code: 'unauthorized' }
  | { code: 'notFound'; message?: string }
  | { code: 'alreadyMember'; message?: string }
  | { code: 'expired'; message?: string }
  | { code: 'rateLimited'; message?: string }
  | { code: 'network' }
  | { code: 'unexpected'; status: number }

export class JoinClubApiException extends Error {
  readonly apiError: JoinClubApiError

  constructor(apiError: JoinClubApiError) {
    super(JoinClubApiException.messageFor(apiError))
    this.name = 'JoinClubApiException'
    this.apiError = apiError
  }

  private static messageFor(apiError: JoinClubApiError): string {
    if (apiError.code === 'validation') {
      return apiError.message ?? 'validation_failed'
    }
    if (apiError.code === 'unauthorized') {
      return 'unauthorized'
    }
    if (apiError.code === 'notFound') {
      return apiError.message ?? 'not_found'
    }
    if (apiError.code === 'alreadyMember') {
      return apiError.message ?? 'already_member'
    }
    if (apiError.code === 'expired') {
      return apiError.message ?? 'expired'
    }
    if (apiError.code === 'rateLimited') {
      return apiError.message ?? 'rate_limited'
    }
    if (apiError.code === 'network') {
      return 'network'
    }
    return String(apiError.status)
  }
}

export async function joinClub(
  request: JoinClubRequest,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubDto> {
  let response: Response
  try {
    response = await fetchFn('/api/clubs/join', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(request),
    })
  } catch {
    throw new JoinClubApiException({ code: 'network' })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (response.status === 401) {
    throw new JoinClubApiException({ code: 'unauthorized' })
  }

  if (response.status === 400) {
    const message = extractErrorString(payload)
    throw new JoinClubApiException({ code: 'validation', message })
  }

  if (response.status === 404) {
    const message = extractErrorString(payload)
    throw new JoinClubApiException({ code: 'notFound', message })
  }

  if (response.status === 409) {
    const message = extractErrorString(payload)
    throw new JoinClubApiException({ code: 'alreadyMember', message })
  }

  if (response.status === 410) {
    const message = extractErrorString(payload)
    throw new JoinClubApiException({ code: 'expired', message })
  }

  if (response.status === 429) {
    const message = extractErrorString(payload)
    throw new JoinClubApiException({ code: 'rateLimited', message })
  }

  if (!response.ok) {
    throw new JoinClubApiException({ code: 'unexpected', status: response.status })
  }

  const data = payload as { clubId?: string; id?: string; name: string; description?: string; role: string }
  return {
    id: data.clubId ?? data.id ?? '',
    name: data.name,
    description: data.description,
    role: data.role,
  }
}

export interface UpdateProfileRequest {
  firstName?: string
  lastName?: string
  displayName?: string
}

export async function updateMemberProfile(
  token: string,
  request: UpdateProfileRequest,
  fetchFn: typeof fetch = fetch,
): Promise<LoginSuccessResponse> {
  let response: Response
  try {
    response = await fetchFn('/api/auth/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(request),
    })
  } catch {
    throw new Error('Network error while updating profile.')
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  if (!response.ok) {
    const errorMsg = extractErrorString(payload) || `Error ${response.status}`
    throw new Error(errorMsg)
  }

  const data = payload as LoginSuccessResponse
  return {
    memberId: data.memberId,
    email: data.email,
    displayName: data.displayName,
    token: data.token,
  }
}

export interface CreateClubEventPayload {
  title: string
  description?: string
  location?: string
  mode?: 'on_site' | 'online' | 'hybrid'
  onlineUrl?: string
  startTimeUtc: string
  endTimeUtc: string
}

export async function createClubEvent(
  clubId: string,
  payload: CreateClubEventPayload,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubEventDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    let errorDetail = `Failed to create club event (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubEventDto
}

export interface UpdateClubEventPayload {
  title: string
  description?: string
  location?: string
  mode?: 'on_site' | 'online' | 'hybrid'
  onlineUrl?: string
  startTimeUtc: string
  endTimeUtc: string
}

export async function updateClubEvent(
  clubId: string,
  eventId: string,
  payload: UpdateClubEventPayload,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubEventDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/events/${eventId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    let errorDetail = `Failed to update club event (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubEventDto
}

export async function setEventRsvp(
  clubId: string,
  eventId: string,
  isAttending: boolean,
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ClubEventDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/events/${eventId}/rsvp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ isAttending }),
  })

  if (!res.ok) {
    let errorDetail = `Failed to update RSVP (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) errorDetail = data.detail
    } catch {
      // ignore
    }
    const error = new Error(errorDetail) as Error & { status?: number }
    error.status = res.status
    throw error
  }

  return (await res.json()) as ClubEventDto
}

/** Preferences stored with the member's account (INC-58). */
export interface MemberPreferencesDto {
  theme: string
  accent: string
  density: string
  reduceMotion: string
  textSize: string
  highContrast: boolean
  /** Null when the member never chose a language. */
  language: string | null
  /** Null when the member never saved preferences (the account still has the defaults). */
  updatedAtUtc: string | null
}

export type MemberPreferencesUpdate = Partial<Omit<MemberPreferencesDto, 'updatedAtUtc' | 'language'>> & {
  language?: string
}

export async function getMemberPreferences(token: string, fetchFn: typeof fetch = fetch): Promise<MemberPreferencesDto> {
  const res = await fetchFn('/api/auth/me/preferences', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Failed to load preferences (${res.status})`)
  return (await res.json()) as MemberPreferencesDto
}

export async function updateMemberPreferences(
  token: string,
  update: MemberPreferencesUpdate,
  fetchFn: typeof fetch = fetch,
): Promise<MemberPreferencesDto> {
  const res = await fetchFn('/api/auth/me/preferences', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(update),
  })
  if (!res.ok) throw new Error(`Failed to save preferences (${res.status})`)
  return (await res.json()) as MemberPreferencesDto
}

/** A failed password or email change (INC-59); code is the server's error code, e.g. wrong_password or email_taken. */
export class AccountChangeError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'AccountChangeError'
    this.code = code
  }
}

async function postAccountChange(url: string, token: string, body: unknown, fetchFn: typeof fetch): Promise<unknown> {
  let res: Response
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new AccountChangeError('network', 'Network error.')
  }
  let payload: unknown
  try {
    payload = await res.json()
  } catch {
    payload = undefined
  }
  if (!res.ok) {
    const p = (payload ?? {}) as { error?: unknown; detail?: unknown }
    throw new AccountChangeError(
      typeof p.error === 'string' ? p.error : `http_${res.status}`,
      typeof p.detail === 'string' ? p.detail : `Error ${res.status}`,
    )
  }
  return payload
}

export async function changeMemberPassword(
  token: string,
  currentPassword: string,
  newPassword: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  await postAccountChange('/api/auth/me/password', token, { currentPassword, newPassword }, fetchFn)
}

/** Changes the email; the response carries a new token, so the member stays logged in. */
export async function changeMemberEmail(
  token: string,
  currentPassword: string,
  newEmail: string,
  fetchFn: typeof fetch = fetch,
): Promise<LoginSuccessResponse> {
  const data = (await postAccountChange('/api/auth/me/email', token, { currentPassword, newEmail }, fetchFn)) as LoginSuccessResponse
  return { memberId: data.memberId, email: data.email, displayName: data.displayName, token: data.token }
}

// ---------------------------------------------------------------------------------------------
// Attachments (INC-109): files on tasks and events.

export interface AttachmentDto {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  isImage: boolean
  uploadedByMemberId: string
  uploadedByName: string
  createdAtUtc: string
}

export type AttachmentTarget = { kind: 'task' | 'event'; id: string }

/** Largest file and most files per task or event; the server checks the same. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_ATTACHMENTS = 10
/** File types that can be attached (the server decides; this only gives a quick message). */
export const ATTACHMENT_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.txt', '.csv', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp']

const attachmentsUrl = (clubId: string, target: AttachmentTarget) =>
  `/api/clubs/${clubId}/${target.kind === 'task' ? 'tasks' : 'events'}/${target.id}/attachments`

async function attachmentError(res: Response, fallback: string): Promise<Error> {
  let detail = fallback
  try {
    const data = await res.json()
    if (data?.detail) detail = data.detail
  } catch {
    // no JSON body
  }
  const error = new Error(detail) as Error & { status?: number }
  error.status = res.status
  return error
}

export async function getAttachments(clubId: string, target: AttachmentTarget, token?: string, fetchFn: typeof fetch = fetch): Promise<AttachmentDto[]> {
  const res = await fetchFn(attachmentsUrl(clubId, target), { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw await attachmentError(res, `Failed to load the files (${res.status})`)
  return res.json()
}

export async function uploadAttachment(clubId: string, target: AttachmentTarget, file: File, token?: string, fetchFn: typeof fetch = fetch): Promise<AttachmentDto> {
  const form = new FormData()
  form.append('file', file, file.name)
  const res = await fetchFn(attachmentsUrl(clubId, target), {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!res.ok) throw await attachmentError(res, `Failed to add the file (${res.status})`)
  return res.json()
}

/** The file itself, for a preview or a download (the request needs the token, so it is fetched). */
export async function getAttachmentBlob(clubId: string, attachmentId: string, token?: string, fetchFn: typeof fetch = fetch): Promise<Blob> {
  const res = await fetchFn(`/api/clubs/${clubId}/attachments/${attachmentId}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw await attachmentError(res, `Failed to open the file (${res.status})`)
  return res.blob()
}

export async function deleteAttachment(clubId: string, attachmentId: string, token?: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(`/api/clubs/${clubId}/attachments/${attachmentId}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw await attachmentError(res, `Failed to remove the file (${res.status})`)
}

/** "Club details" (INC-71): Club Admins change the club's details. */
export async function updateClubDetails(clubId: string, details: CreateClubRequest, token?: string, fetchFn: typeof fetch = fetch): Promise<ClubDto> {
  const res = await fetchFn(`/api/clubs/${clubId}/details`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(details),
  })
  if (!res.ok) {
    let detail = `Failed to save the club details (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) detail = data.detail
    } catch {
      // no JSON body
    }
    const error = new Error(detail) as Error & { status?: number }
    error.status = res.status
    throw error
  }
  return res.json()
}

// ---------------------------------------------------------------------------------------------
// Club logo (INC-73)

async function logoError(res: Response, fallback: string): Promise<Error> {
  let detail = fallback
  try {
    const data = await res.json()
    if (data?.detail) detail = data.detail
  } catch {
    // no JSON body
  }
  const error = new Error(detail) as Error & { status?: number }
  error.status = res.status
  return error
}

export async function uploadClubLogo(clubId: string, picture: Blob, token?: string, fetchFn: typeof fetch = fetch): Promise<{ logoVersion: string }> {
  const form = new FormData()
  form.append('file', picture, 'logo')
  const res = await fetchFn(`/api/clubs/${clubId}/logo`, { method: 'PUT', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form })
  if (!res.ok) throw await logoError(res, `Failed to save the logo (${res.status})`)
  return res.json()
}

export async function removeClubLogo(clubId: string, token?: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(`/api/clubs/${clubId}/logo`, { method: 'DELETE', headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw await logoError(res, `Failed to remove the logo (${res.status})`)
}

export async function getClubLogoBlob(clubId: string, token?: string, fetchFn: typeof fetch = fetch): Promise<Blob> {
  const res = await fetchFn(`/api/clubs/${clubId}/logo`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw await logoError(res, `Failed to load the logo (${res.status})`)
  return res.blob()
}

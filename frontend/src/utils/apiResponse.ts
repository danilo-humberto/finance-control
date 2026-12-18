export type ApiResponse<T> = T | { data: T };

export function unwrapResponseData<T>(responseData: ApiResponse<T>): T {
  if (
    responseData &&
    typeof responseData === 'object' &&
    'data' in responseData
  ) {
    return responseData.data;
  }

  return responseData;
}

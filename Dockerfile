FROM node:24-bookworm-slim AS frontend-build
WORKDIR /web

RUN npm install --global pnpm@11.25.0

COPY src/frontend/package.json src/frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY src/frontend/ ./
RUN pnpm build


FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api-build
WORKDIR /src

COPY src/Dainynas.Api/Dainynas.Api.csproj src/Dainynas.Api/
RUN dotnet restore src/Dainynas.Api/Dainynas.Api.csproj

COPY src/Dainynas.Api/ src/Dainynas.Api/
RUN dotnet publish src/Dainynas.Api/Dainynas.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore


FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app

COPY --from=api-build /app/publish/ ./
COPY --from=frontend-build /web/dist/ ./wwwroot/

ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "Dainynas.Api.dll"]
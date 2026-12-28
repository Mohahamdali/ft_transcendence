from django.db.models import Q
from django.http import Http404
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from . import services
from .models import Game

RECENT_GAMES = 20


def error_response(error):
    message = {
        "friends_only": gettext("You can only play with your friends."),
        "unavailable": gettext("This person is not available for a game."),
        "not_your_turn": gettext("It is not your turn."),
        "illegal": gettext("This move is not allowed."),
        "too_late": gettext("This game has already changed. Refresh the page."),
    }[str(error)]
    forbidden = str(error) in ("friends_only", "unavailable")
    return Response(
        {"error": message},
        status=status.HTTP_403_FORBIDDEN if forbidden else status.HTTP_409_CONFLICT,
    )


class InviteThrottle(UserRateThrottle):
    scope = "game_invite"
    rate = "20/min"


class GameListView(APIView):
    def get_throttles(self):
        return [InviteThrottle()] if self.request.method == "POST" else []

    def get(self, request):
        games = Game.objects.of(request.user).with_players()
        finished = Game.objects.of(request.user).filter(status=Game.Status.FINISHED)
        won = finished.filter(Q(player1=request.user, winner=1) | Q(player2=request.user, winner=2)).count()
        drawn = finished.filter(winner__isnull=True).count()
        return Response(
            {
                "open": [game.payload() for game in games.filter(status__in=Game.OPEN)],
                "recent": [game.payload() for game in games.filter(status=Game.Status.FINISHED)[:RECENT_GAMES]],
                "stats": {"won": won, "drawn": drawn, "lost": finished.count() - won - drawn},
            }
        )

    def post(self, request):
        kind, opponent = request.data.get("kind"), request.data.get("opponent")
        if kind not in Game.Kind.values or type(opponent) is not int:
            return Response({"error": gettext("Choose a game and a friend.")}, status=status.HTTP_400_BAD_REQUEST)
        try:
            game, created = services.invite(request.user, opponent, kind)
        except services.GameError as error:
            return error_response(error)
        return Response(game.payload(), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class GameDetailView(APIView):
    def get(self, request, game_id):
        game = Game.objects.of(request.user).with_players().filter(pk=game_id).first()
        if game is None:
            raise Http404
        return Response(game.payload())


class GameActionView(APIView):
    def post(self, request, game_id, action):
        try:
            if action == "move":
                game = services.play(request.user, game_id, request.data.get("cell"))
            elif action == "accept":
                game = services.accept(request.user, game_id)
            else:
                game = services.leave(request.user, game_id)
        except Game.DoesNotExist:
            raise Http404
        except services.GameError as error:
            return error_response(error)
        return Response(game.payload())
